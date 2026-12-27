import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { GUEST_LAST_PLAYED_KEY } from '../types/music';
import type { ChunkEvent, ChunkState, Track } from '../types/music';
import { readXSRFToken, useAuth } from './useAuth';

interface WAVFormat {
    sampleRate: number;
    channels: number;
    bitsPerSample: number;
    dataOffset: number;
}

const DEFAULT_WAV_FORMAT: WAVFormat = {
    sampleRate: 22050,
    channels: 2,
    bitsPerSample: 16,
    dataOffset: 44,
};

interface PlayerContextValue {
    currentTrack: Track | null;
    queue: Track[];
    isPlaying: boolean;
    isBuffering: boolean;
    currentTime: number;
    duration: number;
    volume: number;
    muted: boolean;
    chunkStates: ChunkState[];
    currentChunkIndex: number;
    bytesLoaded: number;
    chunkEvents: ChunkEvent[];
    playCountOverrides: Record<number, number>;
    inspectorOpen: boolean;
    setInspectorOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
    playTrack: (track: Track, newQueue?: Track[], startAtSeconds?: number) => void;
    updateQueue: (updater: Track[] | ((prev: Track[]) => Track[])) => void;
    removeFromQueue: (trackUuid: string) => void;
    togglePlayPause: () => void;
    playNext: () => void;
    playPrevious: () => void;
    seekTo: (seconds: number) => void;
    seekToChunk: (chunkIndex: number) => void;
    setVolume: (vol: number) => void;
    toggleMute: () => void;
    clearChunkLog: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

function parseID3v2TagSize(raw: ArrayBuffer): number {
    if (raw.byteLength < 10) return 0;
    const view = new DataView(raw);
    if (view.getUint8(0) !== 0x49 || view.getUint8(1) !== 0x44 || view.getUint8(2) !== 0x33) {
        return 0;
    }
    const flags = view.getUint8(5);
    const size =
        ((view.getUint8(6) & 0x7f) << 21) |
        ((view.getUint8(7) & 0x7f) << 14) |
        ((view.getUint8(8) & 0x7f) << 7) |
        (view.getUint8(9) & 0x7f);
    const footer = (flags & 0x10) !== 0 ? 10 : 0;
    return 10 + size + footer;
}

function parseWAVHeader(raw: ArrayBuffer): WAVFormat {
    if (raw.byteLength < 44) return DEFAULT_WAV_FORMAT;
    const view = new DataView(raw);
    const tag = (off: number) =>
        String.fromCharCode(view.getUint8(off), view.getUint8(off + 1), view.getUint8(off + 2), view.getUint8(off + 3));

    if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return DEFAULT_WAV_FORMAT;

    let sampleRate = 22050;
    let channels = 2;
    let bitsPerSample = 16;
    let dataOffset = 44;

    let off = 12;
    while (off + 8 <= raw.byteLength) {
        const id = tag(off);
        const size = view.getUint32(off + 4, true);
        if (id === 'fmt ' && off + 8 + 16 <= raw.byteLength) {
            channels = view.getUint16(off + 10, true) || 2;
            sampleRate = view.getUint32(off + 12, true) || 22050;
            bitsPerSample = view.getUint16(off + 22, true) || 16;
        } else if (id === 'data') {
            dataOffset = off + 8;
            break;
        }
        off += 8 + size + (size % 2);
    }

    return { sampleRate, channels, bitsPerSample, dataOffset };
}

export function PlayerProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated } = useAuth();
    const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
    const [queue, setQueue] = useState<Track[]>([]);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isBuffering, setIsBuffering] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [volume, setVolumeState] = useState(0.8);
    const [muted, setMuted] = useState(false);
    const [chunkStates, setChunkStates] = useState<ChunkState[]>([]);
    const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
    const [bytesLoaded, setBytesLoaded] = useState(0);
    const [chunkEvents, setChunkEvents] = useState<ChunkEvent[]>([]);
    const [playCountOverrides, setPlayCountOverrides] = useState<Record<number, number>>({});
    const [inspectorOpen, setInspectorOpen] = useState(true);

    const audioCtxRef = useRef<AudioContext | null>(null);
    const gainNodeRef = useRef<GainNode | null>(null);
    const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
    const mseCleanupRef = useRef<(() => void) | null>(null);

    const sessionRef = useRef(0);
    const abortRef = useRef<AbortController | null>(null);
    const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
    const bufferCacheRef = useRef<
        Map<number, { buffer: AudioBuffer; bytes: number; startSec: number; endSec: number }>
    >(new Map());
    const mseChunkCacheRef = useRef<Map<number, ArrayBuffer>>(new Map());
    const id3OffsetBytesRef = useRef(0);
    const wavFormatRef = useRef<WAVFormat>(DEFAULT_WAV_FORMAT);
    const wavFormatKnownRef = useRef(false);
    const bufferingRef = useRef(false);
    const chunkStatesRef = useRef<ChunkState[]>([]);
    const inflightRef = useRef<Map<number, Promise<ArrayBuffer | null>>>(new Map());
    const scheduledUntilChunkRef = useRef(-1);
    const bufferedUntilSecRef = useRef(0);
    const loadingNextRef = useRef(false);
    const nextScheduleTimeRef = useRef(0);
    const playAnchorCtxTimeRef = useRef(0);
    const playAnchorSongSecRef = useRef(0);
    const pausedAtSecRef = useRef(0);
    const isPlayingRef = useRef(false);
    const trackRef = useRef<Track | null>(null);
    const queueRef = useRef<Track[]>([]);
    const modeRef = useRef<'wav' | 'mse' | 'native'>('wav');
    const lastProgressSyncAtRef = useRef(0);
    const lastProgressSyncSecRef = useRef(-1);
    const lastProgressTrackRef = useRef<string | null>(null);
    const isAuthenticatedRef = useRef(isAuthenticated);
    isAuthenticatedRef.current = isAuthenticated;

    const syncPlaybackProgress = useCallback((track: Track | null, posSec: number, immediate = false) => {
        if (!track) return;
        const clamped = Math.max(0, Math.min(Math.max(0, track.duration_seconds), posSec));
        const now = Date.now();
        const sameTrack = lastProgressTrackRef.current === track.uuid;

        // Avoid redundant immediate syncs for the exact same track position and throttle background ticks to 10s.
        if (sameTrack) {
            if (immediate) {
                if (
                    Math.abs(clamped - lastProgressSyncSecRef.current) < 0.25 &&
                    now - lastProgressSyncAtRef.current < 1000
                ) {
                    return;
                }
            } else if (now - lastProgressSyncAtRef.current < 10000) {
                return;
            }
        }

        lastProgressTrackRef.current = track.uuid;
        lastProgressSyncAtRef.current = now;
        lastProgressSyncSecRef.current = clamped;

        try {
            localStorage.setItem(
                GUEST_LAST_PLAYED_KEY,
                JSON.stringify({ track_uuid: track.uuid, position_seconds: clamped }),
            );
        } catch {
            // Ignore storage errors in restricted browsing contexts.
        }

        if (!isAuthenticatedRef.current) return;

        void fetch(`/tracks/${track.uuid}/progress`, {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-XSRF-TOKEN': readXSRFToken(),
            },
            body: JSON.stringify({ position_seconds: clamped }),
        }).catch(() => {});
    }, []);

    const setBufferingState = useCallback((buffering: boolean) => {
        bufferingRef.current = buffering;
        setIsBuffering(buffering);
    }, []);

    const normalizeChunkStates = useCallback(() => {
        let changed = false;
        for (let i = 0; i < chunkStatesRef.current.length; i++) {
            const st = chunkStatesRef.current[i];
            if (st === 'playing' || st === 'fetching') {
                chunkStatesRef.current[i] =
                    bufferCacheRef.current.has(i) || mseChunkCacheRef.current.has(i) ? 'buffered' : 'idle';
                changed = true;
            }
        }
        if (changed) {
            setChunkStates([...chunkStatesRef.current]);
        }
    }, []);

    const ensureAudioContext = useCallback(() => {
        if (!audioCtxRef.current) {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const ctx = new AudioCtx();
            const gain = ctx.createGain();
            gain.gain.value = muted ? 0 : volume;
            gain.connect(ctx.destination);
            audioCtxRef.current = ctx;
            gainNodeRef.current = gain;
        }
        if (audioCtxRef.current.state === 'suspended') {
            void audioCtxRef.current.resume();
        }
        return audioCtxRef.current;
    }, [muted, volume]);

    const stopAllScheduledNodes = useCallback(() => {
        for (const src of activeSourcesRef.current) {
            try {
                src.onended = null;
                src.stop();
                src.disconnect();
            } catch {
                // Node already stopped.
            }
        }
        activeSourcesRef.current.clear();
        normalizeChunkStates();
    }, [normalizeChunkStates]);

    const stopHtmlAudio = useCallback(() => {
        if (mseCleanupRef.current) {
            mseCleanupRef.current();
            mseCleanupRef.current = null;
        }
        if (htmlAudioRef.current) {
            const old = htmlAudioRef.current;
            htmlAudioRef.current = null;
            old.pause();
            old.removeAttribute('src');
            old.load();
        }
    }, []);

    const cancelNetworkFetches = useCallback(() => {
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }
        inflightRef.current.clear();
        loadingNextRef.current = false;
        normalizeChunkStates();
    }, [normalizeChunkStates]);

    const appendChunkEvent = useCallback((evt: ChunkEvent) => {
        setChunkEvents((prev) => [evt, ...prev].slice(0, 40));
    }, []);

    const syncChunkStatesUI = useCallback(() => {
        setChunkStates([...chunkStatesRef.current]);
    }, []);

    const decodePCMChunk = useCallback(
        (ctx: AudioContext, rawBytes: ArrayBuffer, chunkIndex: number, chunkSize: number) => {
            if (chunkIndex === 0) {
                wavFormatRef.current = parseWAVHeader(rawBytes);
                wavFormatKnownRef.current = true;
            }
            const fmt = wavFormatRef.current;
            const frameBytes = Math.max(2, fmt.channels * (fmt.bitsPerSample / 8));
            const byteOffset = chunkIndex * chunkSize;
            const headerSkip =
                chunkIndex === 0
                    ? Math.min(rawBytes.byteLength, fmt.dataOffset)
                    : (frameBytes - ((byteOffset - fmt.dataOffset) % frameBytes)) % frameBytes;
            const pcmByteLen = Math.max(0, rawBytes.byteLength - headerSkip);
            const frameCount = Math.floor(pcmByteLen / frameBytes);

            const audioBuffer = ctx.createBuffer(fmt.channels, Math.max(1, frameCount), fmt.sampleRate);
            if (frameCount > 0 && fmt.bitsPerSample === 16) {
                const view = new DataView(rawBytes, headerSkip, frameCount * frameBytes);
                for (let ch = 0; ch < fmt.channels; ch++) {
                    const data = audioBuffer.getChannelData(ch);
                    for (let i = 0; i < frameCount; i++) {
                        data[i] = view.getInt16(i * frameBytes + ch * 2, true) / 32768;
                    }
                }
            }

            const pcmStartByte = Math.max(0, byteOffset + headerSkip - fmt.dataOffset);
            const startSec = pcmStartByte / (fmt.sampleRate * frameBytes);
            const endSec = startSec + frameCount / fmt.sampleRate;
            return { buffer: audioBuffer, startSec, endSec };
        },
        [],
    );

    const fetchChunkBytes = useCallback(
        async (track: Track, chunkIndex: number, session: number, signal: AbortSignal): Promise<ArrayBuffer | null> => {
            if (session !== sessionRef.current) return null;
            const existing = inflightRef.current.get(chunkIndex);
            if (existing) return existing;

            const chunkSize = track.chunk_size || 65536;
            const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
            if (chunkIndex < 0 || chunkIndex >= totalChunks) return null;

            const start = chunkIndex * chunkSize;
            const end = Math.min(start + chunkSize - 1, track.file_size - 1);
            const rangeHeader = `bytes=${start}-${end}`;

            chunkStatesRef.current[chunkIndex] = 'fetching';
            syncChunkStatesUI();

            const startedAt = performance.now();
            const promise = (async (): Promise<ArrayBuffer | null> => {
                try {
                    const response = await fetch(`/stream/tracks/${track.uuid}`, {
                        headers: { Range: rangeHeader },
                        signal,
                    });
                    if (!response.ok) {
                        throw new Error(`Stream chunk failed with HTTP ${response.status}`);
                    }
                    const buf = await response.arrayBuffer();
                    if (session !== sessionRef.current) return null;

                    chunkStatesRef.current[chunkIndex] = 'buffered';
                    syncChunkStatesUI();
                    setBytesLoaded((prev) => prev + buf.byteLength);

                    appendChunkEvent({
                        id: `${session}-${chunkIndex}-${Date.now()}`,
                        trackId: track.id,
                        trackTitle: track.title,
                        chunkIndex,
                        chunkTotal: totalChunks,
                        range: rangeHeader,
                        status: response.status,
                        bytes: buf.byteLength,
                        durationMs: Math.round(performance.now() - startedAt),
                    });

                    return buf;
                } catch (err) {
                    if (err instanceof DOMException && err.name === 'AbortError') {
                        if (session === sessionRef.current && chunkStatesRef.current[chunkIndex] === 'fetching') {
                            chunkStatesRef.current[chunkIndex] =
                                bufferCacheRef.current.has(chunkIndex) || mseChunkCacheRef.current.has(chunkIndex)
                                    ? 'buffered'
                                    : 'idle';
                            syncChunkStatesUI();
                        }
                        appendChunkEvent({
                            id: `${session}-${chunkIndex}-abort-${Date.now()}`,
                            trackId: track.id,
                            trackTitle: track.title,
                            chunkIndex,
                            chunkTotal: totalChunks,
                            range: rangeHeader,
                            status: 0,
                            bytes: 0,
                            durationMs: Math.round(performance.now() - startedAt),
                            aborted: true,
                        });
                        return null;
                    }
                    throw err;
                } finally {
                    if (session === sessionRef.current) {
                        inflightRef.current.delete(chunkIndex);
                    }
                }
            })();

            inflightRef.current.set(chunkIndex, promise);
            return promise;
        },
        [appendChunkEvent, syncChunkStatesUI],
    );

    const probeWAVFormat = useCallback(async (track: Track, session: number, signal: AbortSignal) => {
        if (wavFormatKnownRef.current || session !== sessionRef.current) return;
        try {
            const probeEnd = Math.min(127, Math.max(0, track.file_size - 1));
            const response = await fetch(`/stream/tracks/${track.uuid}`, {
                headers: { Range: `bytes=0-${probeEnd}` },
                signal,
            });
            if (!response.ok || session !== sessionRef.current) return;
            const buf = await response.arrayBuffer();
            if (session !== sessionRef.current) return;
            wavFormatRef.current = parseWAVHeader(buf);
            wavFormatKnownRef.current = true;
            setBytesLoaded((prev) => prev + buf.byteLength);
        } catch {
            // Fall back to default synthesized WAV format if header probe fails.
        }
    }, []);

    const getWAVTargetChunk = useCallback((track: Track, fromSec: number) => {
        const chunkSize = track.chunk_size || 65536;
        const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
        const fmt = wavFormatRef.current;
        const frameBytes = Math.max(2, fmt.channels * (fmt.bitsPerSample / 8));
        const targetByte = fmt.dataOffset + Math.floor(Math.max(0, fromSec) * fmt.sampleRate) * frameBytes;
        return {
            chunkSize,
            totalChunks,
            targetChunk: Math.min(totalChunks - 1, Math.max(0, Math.floor(targetByte / chunkSize))),
        };
    }, []);

    const ensureDecodedChunk = useCallback(
        async (track: Track, chunkIndex: number, session: number, signal: AbortSignal) => {
            if (bufferCacheRef.current.has(chunkIndex)) {
                return bufferCacheRef.current.get(chunkIndex) ?? null;
            }
            const buf = await fetchChunkBytes(track, chunkIndex, session, signal);
            if (!buf || session !== sessionRef.current) return null;

            const ctx = ensureAudioContext();
            const decoded = decodePCMChunk(ctx, buf, chunkIndex, track.chunk_size || 65536);
            const entry = { ...decoded, bytes: buf.byteLength };
            bufferCacheRef.current.set(chunkIndex, entry);
            return entry;
        },
        [decodePCMChunk, ensureAudioContext, fetchChunkBytes],
    );

    const advanceToNextTrack = useCallback(
        (finishedTrackId: number) => {
            const q = queueRef.current;
            const curIdx = q.findIndex((t) => t.id === finishedTrackId);
            if (curIdx >= 0 && curIdx + 1 < q.length) {
                playTrackInternal(q[curIdx + 1]);
            } else {
                isPlayingRef.current = false;
                setIsPlaying(false);
                pausedAtSecRef.current = 0;
                setCurrentTime(0);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );

    const scheduleSingleWAVChunk = useCallback(
        (
            track: Track,
            idx: number,
            entry: { buffer: AudioBuffer; startSec: number; endSec: number },
            fromSec: number,
            isInitialChunk: boolean,
            session: number,
        ) => {
            const ctx = ensureAudioContext();
            const gain = gainNodeRef.current;
            if (!gain || session !== sessionRef.current || !isPlayingRef.current) return;

            const chunkSize = track.chunk_size || 65536;
            const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));

            let offsetInChunk = 0;
            if (isInitialChunk && fromSec > entry.startSec) {
                offsetInChunk = Math.min(entry.buffer.duration - 0.01, Math.max(0, fromSec - entry.startSec));
            }

            const playDur = Math.max(0.01, entry.buffer.duration - offsetInChunk);
            let when = nextScheduleTimeRef.current;
            if (isInitialChunk) {
                when = ctx.currentTime + 0.02;
                playAnchorCtxTimeRef.current = when;
                playAnchorSongSecRef.current = fromSec;
            } else if (when < ctx.currentTime + 0.01) {
                // Re-anchor clock if network delayed the chunk past its scheduled slot.
                when = ctx.currentTime + 0.01;
                playAnchorCtxTimeRef.current = when;
                playAnchorSongSecRef.current = entry.startSec;
            }

            const src = ctx.createBufferSource();
            src.buffer = entry.buffer;
            src.connect(gain);
            src.start(when, offsetInChunk);
            activeSourcesRef.current.add(src);

            nextScheduleTimeRef.current = when + playDur;
            bufferedUntilSecRef.current = entry.endSec;
            scheduledUntilChunkRef.current = idx;
            setBufferingState(false);

            chunkStatesRef.current[idx] = 'playing';
            setCurrentChunkIndex(idx);
            syncChunkStatesUI();

            src.onended = () => {
                activeSourcesRef.current.delete(src);
                if (session !== sessionRef.current) return;

                if (chunkStatesRef.current[idx] === 'playing') {
                    chunkStatesRef.current[idx] = 'buffered';
                    syncChunkStatesUI();
                }

                if (idx + 1 >= totalChunks && isPlayingRef.current) {
                    setTimeout(() => {
                        if (sessionRef.current === session && isPlayingRef.current) {
                            advanceToNextTrack(track.id);
                        }
                    }, 40);
                }
            };
        },
        [advanceToNextTrack, ensureAudioContext, setBufferingState, syncChunkStatesUI],
    );

    const startWAVPlayback = useCallback(
        async (track: Track, fromSec: number, session: number, forcedChunk?: number) => {
            if (session !== sessionRef.current || !isPlayingRef.current) return;

            const ctx = ensureAudioContext();
            if (!abortRef.current) {
                abortRef.current = new AbortController();
            }
            const signal = abortRef.current.signal;

            playAnchorSongSecRef.current = fromSec;
            playAnchorCtxTimeRef.current = ctx.currentTime;

            // Only read the 128-byte RIFF header if WAV format wasn't inspected yet (never download Chunk 0 just for headers).
            if (fromSec > 0 && !wavFormatKnownRef.current) {
                await probeWAVFormat(track, session, signal);
                if (session !== sessionRef.current || !isPlayingRef.current) return;
            }

            const computed = getWAVTargetChunk(track, fromSec);
            const startChunk =
                typeof forcedChunk === 'number'
                    ? Math.min(computed.totalChunks - 1, Math.max(0, forcedChunk))
                    : computed.targetChunk;

            setBufferingState(!bufferCacheRef.current.has(startChunk));
            setCurrentChunkIndex(startChunk);

            // Load ONLY the single initial chunk for the current position — never the whole song!
            const entry = await ensureDecodedChunk(track, startChunk, session, signal);
            if (!entry || session !== sessionRef.current || !isPlayingRef.current) {
                if (session === sessionRef.current) setBufferingState(false);
                return;
            }

            setBufferingState(false);
            scheduleSingleWAVChunk(track, startChunk, entry, fromSec, true, session);
        },
        [
            ensureAudioContext,
            ensureDecodedChunk,
            getWAVTargetChunk,
            probeWAVFormat,
            scheduleSingleWAVChunk,
            setBufferingState,
        ],
    );

    const prefetchPausedWAVChunk = useCallback(
        async (track: Track, fromSec: number, session: number, forcedChunk?: number) => {
            if (!abortRef.current) {
                abortRef.current = new AbortController();
            }
            const signal = abortRef.current.signal;

            if (fromSec > 0 && !wavFormatKnownRef.current) {
                await probeWAVFormat(track, session, signal);
                if (session !== sessionRef.current || isPlayingRef.current) return;
            }

            const computed = getWAVTargetChunk(track, fromSec);
            const targetChunk =
                typeof forcedChunk === 'number'
                    ? Math.min(computed.totalChunks - 1, Math.max(0, forcedChunk))
                    : computed.targetChunk;

            setCurrentChunkIndex(targetChunk);
            if (bufferCacheRef.current.has(targetChunk)) {
                setBufferingState(false);
                return;
            }

            setBufferingState(true);
            try {
                await ensureDecodedChunk(track, targetChunk, session, signal);
            } finally {
                if (session === sessionRef.current && !isPlayingRef.current) {
                    setBufferingState(false);
                }
            }
        },
        [ensureDecodedChunk, getWAVTargetChunk, probeWAVFormat, setBufferingState],
    );

    const getBufferedRangeAt = (buffered: TimeRanges, timeSec: number): [number, number] | null => {
        for (let i = 0; i < buffered.length; i++) {
            const start = buffered.start(i);
            const end = buffered.end(i);
            if (timeSec >= start - 0.15 && timeSec <= end + 0.15) {
                return [start, end];
            }
        }
        return null;
    };

    const startNativeRangePlayback = useCallback(
        async (track: Track, fromSec: number, session: number, autoPlay: boolean) => {
            if (mseCleanupRef.current) {
                mseCleanupRef.current();
                mseCleanupRef.current = null;
            }
            const audio = new Audio();
            htmlAudioRef.current = audio;
            audio.preload = 'auto';
            audio.volume = muted ? 0 : volume;
            modeRef.current = 'native';

            const applySeek = () => {
                if (sessionRef.current !== session) return;
                if (fromSec > 0 && Number.isFinite(audio.duration) && audio.duration > 0) {
                    audio.currentTime = Math.min(audio.duration - 0.05, fromSec);
                } else if (fromSec > 0) {
                    audio.currentTime = fromSec;
                }
            };

            const onCanPlay = () => {
                if (sessionRef.current !== session) return;
                setBufferingState(false);
                if (autoPlay && isPlayingRef.current && audio.paused) {
                    void audio.play().catch(() => {});
                }
            };

            const onEnded = () => {
                if (sessionRef.current === session) advanceToNextTrack(track.id);
            };

            audio.addEventListener('canplay', onCanPlay);
            if (fromSec > 0) {
                audio.addEventListener('loadedmetadata', applySeek, { once: true });
            }
            audio.onended = onEnded;

            mseCleanupRef.current = () => {
                audio.removeEventListener('canplay', onCanPlay);
                audio.removeEventListener('loadedmetadata', applySeek);
                audio.onended = null;
            };

            audio.src = `/stream/tracks/${track.uuid}`;
            if (autoPlay && isPlayingRef.current) {
                void audio.play().catch(() => {});
            }
        },
        [advanceToNextTrack, muted, setBufferingState, volume],
    );

    const startMSEOrNativePlayback = useCallback(
        async (track: Track, fromSec: number, session: number, autoPlay = true, forcedChunk?: number) => {
            const mime = (track.audio_mime || 'audio/mpeg').toLowerCase();
            const isMP3 = mime === 'audio/mpeg' || mime === 'audio/mp3';
            const canMSE = isMP3 && typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/mpeg');

            if (!canMSE) {
                await startNativeRangePlayback(track, fromSec, session, autoPlay);
                return;
            }

            if (mseCleanupRef.current) {
                mseCleanupRef.current();
                mseCleanupRef.current = null;
            }

            const audio = new Audio();
            htmlAudioRef.current = audio;
            audio.preload = 'auto';
            audio.volume = muted ? 0 : volume;
            modeRef.current = 'mse';

            if (!abortRef.current) {
                abortRef.current = new AbortController();
            }
            const signal = abortRef.current.signal;
            const chunkSize = track.chunk_size || 65536;
            const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
            const durationSec = Math.max(0.1, track.duration_seconds);

            const knownId3Offset = id3OffsetBytesRef.current;
            const audioByteLen = Math.max(1, track.file_size - knownId3Offset);
            const targetByte = fromSec <= 0 ? 0 : knownId3Offset + Math.floor((fromSec / durationSec) * audioByteLen);

            const startChunk =
                typeof forcedChunk === 'number'
                    ? Math.min(totalChunks - 1, Math.max(0, forcedChunk))
                    : Math.min(totalChunks - 1, Math.max(0, Math.floor(targetByte / chunkSize)));

            const mediaSource = new MediaSource();
            const objectUrl = URL.createObjectURL(mediaSource);

            let nextChunkToFetch = startChunk;
            let sourceBuffer: SourceBuffer | null = null;
            let appending = false;
            let appliedInitialTimestamp = false;
            let pendingInitialSeek = fromSec > 0;
            let emptyAppendCount = 0;
            let fellBack = false;

            setCurrentChunkIndex(startChunk);
            setBufferingState(!mseChunkCacheRef.current.has(startChunk));

            const triggerNativeFallback = () => {
                if (fellBack || session !== sessionRef.current) return;
                fellBack = true;
                if (mseCleanupRef.current) {
                    mseCleanupRef.current();
                    mseCleanupRef.current = null;
                }
                setBufferingState(false);
                void startNativeRangePlayback(track, fromSec, session, autoPlay);
            };

            const getMSEChunk = async (idx: number): Promise<ArrayBuffer | null> => {
                const cached = mseChunkCacheRef.current.get(idx);
                if (cached) return cached;
                const fetched = await fetchChunkBytes(track, idx, session, signal);
                if (fetched && session === sessionRef.current) {
                    mseChunkCacheRef.current.set(idx, fetched);
                }
                return fetched;
            };

            const appendNext = async () => {
                if (
                    fellBack ||
                    appending ||
                    !sourceBuffer ||
                    sourceBuffer.updating ||
                    nextChunkToFetch >= totalChunks ||
                    session !== sessionRef.current
                ) {
                    return;
                }
                if (!isPlayingRef.current && nextChunkToFetch > startChunk) {
                    return;
                }
                appending = true;
                let idx = nextChunkToFetch;
                try {
                    let buf = await getMSEChunk(idx);
                    if (!buf || session !== sessionRef.current || mediaSource.readyState !== 'open' || !sourceBuffer) {
                        return;
                    }

                    let sliceOffset = 0;

                    // Inspect Chunk 0 for large ID3v2 headers (e.g., embedded cover art) so MSE never stalls on metadata-only bytes.
                    if (idx === 0) {
                        const id3End = parseID3v2TagSize(buf);
                        if (id3End > 0 && id3End < track.file_size) {
                            id3OffsetBytesRef.current = id3End;
                            if (id3End >= buf.byteLength) {
                                const audioStartChunk = Math.min(totalChunks - 1, Math.floor(id3End / chunkSize));
                                const skippedBuf = await getMSEChunk(audioStartChunk);
                                if (
                                    !skippedBuf ||
                                    session !== sessionRef.current ||
                                    mediaSource.readyState !== 'open' ||
                                    !sourceBuffer
                                ) {
                                    return;
                                }
                                idx = audioStartChunk;
                                buf = skippedBuf;
                                sliceOffset = Math.max(0, id3End - audioStartChunk * chunkSize);
                                if (sliceOffset >= buf.byteLength && audioStartChunk + 1 < totalChunks) {
                                    idx = audioStartChunk + 1;
                                    const nextAudioBuf = await getMSEChunk(idx);
                                    if (
                                        !nextAudioBuf ||
                                        session !== sessionRef.current ||
                                        mediaSource.readyState !== 'open' ||
                                        !sourceBuffer
                                    ) {
                                        return;
                                    }
                                    buf = nextAudioBuf;
                                    sliceOffset = 0;
                                }
                            } else {
                                sliceOffset = id3End;
                            }
                        }
                    } else if (id3OffsetBytesRef.current > 0 && idx * chunkSize < id3OffsetBytesRef.current) {
                        const id3End = id3OffsetBytesRef.current;
                        const chunkEndByte = idx * chunkSize + buf.byteLength;
                        if (id3End >= chunkEndByte) {
                            const audioStartChunk = Math.min(totalChunks - 1, Math.floor(id3End / chunkSize));
                            const skippedBuf = await getMSEChunk(audioStartChunk);
                            if (
                                !skippedBuf ||
                                session !== sessionRef.current ||
                                mediaSource.readyState !== 'open' ||
                                !sourceBuffer
                            ) {
                                return;
                            }
                            idx = audioStartChunk;
                            buf = skippedBuf;
                            sliceOffset = Math.max(0, id3End - audioStartChunk * chunkSize);
                        } else {
                            sliceOffset = id3End - idx * chunkSize;
                        }
                    }

                    if (!appliedInitialTimestamp) {
                        const activeId3 = id3OffsetBytesRef.current;
                        const activeAudioLen = Math.max(1, track.file_size - activeId3);
                        const firstAudioByte = Math.max(activeId3, idx * chunkSize + sliceOffset);
                        const chunkStartSec =
                            idx === 0 || firstAudioByte <= activeId3
                                ? 0
                                : Math.max(0, ((firstAudioByte - activeId3) / activeAudioLen) * durationSec);
                        if (chunkStartSec > 0) {
                            sourceBuffer.timestampOffset = chunkStartSec;
                        }
                        appliedInitialTimestamp = true;
                    }

                    nextChunkToFetch = idx + 1;
                    setCurrentChunkIndex(idx);
                    const appendBytes = sliceOffset > 0 ? buf.slice(sliceOffset) : buf;
                    sourceBuffer.appendBuffer(appendBytes);
                } catch {
                    triggerNativeFallback();
                } finally {
                    appending = false;
                }
            };

            const onUpdateEnd = () => {
                if (fellBack || session !== sessionRef.current || !sourceBuffer) return;
                setBufferingState(false);

                if (audio.buffered.length === 0) {
                    if (nextChunkToFetch < totalChunks && emptyAppendCount < 8) {
                        emptyAppendCount++;
                        void appendNext();
                    } else if (nextChunkToFetch < totalChunks) {
                        triggerNativeFallback();
                    }
                    return;
                }

                emptyAppendCount = 0;

                if (pendingInitialSeek) {
                    pendingInitialSeek = false;
                    const range = getBufferedRangeAt(audio.buffered, fromSec);
                    const bStart = range ? range[0] : audio.buffered.start(0);
                    const bEnd = range ? range[1] : audio.buffered.end(0);
                    const target = Math.max(bStart + 0.01, Math.min(fromSec, Math.max(bStart + 0.01, bEnd - 0.05)));
                    if (Number.isFinite(target)) {
                        audio.currentTime = target;
                    }
                } else if (audio.currentTime < audio.buffered.start(0) - 0.01) {
                    audio.currentTime = audio.buffered.start(0);
                }

                if (autoPlay && isPlayingRef.current && audio.paused) {
                    void audio.play().catch(() => {});
                }

                if (nextChunkToFetch >= totalChunks && mediaSource.readyState === 'open' && !sourceBuffer.updating) {
                    try {
                        mediaSource.endOfStream();
                    } catch {
                        // Already ended.
                    }
                }
            };

            const onSourceOpen = () => {
                if (fellBack || session !== sessionRef.current) return;
                try {
                    sourceBuffer = mediaSource.addSourceBuffer('audio/mpeg');
                    sourceBuffer.addEventListener('updateend', onUpdateEnd);
                    sourceBuffer.addEventListener('error', triggerNativeFallback);
                    void appendNext();
                } catch {
                    triggerNativeFallback();
                }
            };

            const onTimeUpdate = () => {
                if (fellBack || session !== sessionRef.current || !isPlayingRef.current) return;
                const pos = audio.currentTime;
                setCurrentTime(pos);
                syncPlaybackProgress(track, pos);
                const approxIdx = Math.min(totalChunks - 1, Math.max(0, Math.floor((pos / durationSec) * totalChunks)));
                setCurrentChunkIndex(approxIdx);

                const activeRange = getBufferedRangeAt(audio.buffered, pos);
                const bufferedEnd = activeRange ? activeRange[1] : pos;
                const leadTime = Math.min(1.0, Math.max(0.3, (track.buffer_seconds || 2) * 0.35));
                if (bufferedEnd - pos <= leadTime && nextChunkToFetch < totalChunks) {
                    void appendNext();
                }
            };

            mediaSource.addEventListener('sourceopen', onSourceOpen, { once: true });
            audio.addEventListener('timeupdate', onTimeUpdate);
            audio.addEventListener('error', triggerNativeFallback);
            audio.onended = () => {
                if (sessionRef.current === session) advanceToNextTrack(track.id);
            };
            mseCleanupRef.current = () => {
                mediaSource.removeEventListener('sourceopen', onSourceOpen);
                sourceBuffer?.removeEventListener('updateend', onUpdateEnd);
                sourceBuffer?.removeEventListener('error', triggerNativeFallback);
                audio.removeEventListener('timeupdate', onTimeUpdate);
                audio.removeEventListener('error', triggerNativeFallback);
                audio.onended = null;
                URL.revokeObjectURL(objectUrl);
            };

            audio.src = objectUrl;
            if (autoPlay && isPlayingRef.current) {
                void audio.play().catch(() => {});
            }
        },
        [advanceToNextTrack, fetchChunkBytes, muted, setBufferingState, startNativeRangePlayback, volume],
    );

    const playTrackInternal = useCallback(
        (track: Track, newQueue?: Track[], startAtSeconds?: number) => {
            const session = ++sessionRef.current;

            cancelNetworkFetches();
            stopAllScheduledNodes();
            stopHtmlAudio();
            bufferCacheRef.current.clear();
            mseChunkCacheRef.current.clear();
            id3OffsetBytesRef.current = 0;
            wavFormatRef.current = DEFAULT_WAV_FORMAT;
            wavFormatKnownRef.current = false;
            setBufferingState(false);

            if (newQueue) {
                queueRef.current = newQueue;
                setQueue(newQueue);
            } else if (!queueRef.current.some((t) => t.id === track.id)) {
                const updated = [track, ...queueRef.current];
                queueRef.current = updated;
                setQueue(updated);
            }

            const startSec =
                typeof startAtSeconds === 'number' && Number.isFinite(startAtSeconds) && startAtSeconds > 0
                    ? Math.max(0, Math.min(Math.max(0, track.duration_seconds - 0.1), startAtSeconds))
                    : 0;

            const chunkSize = track.chunk_size || 65536;
            const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
            chunkStatesRef.current = Array.from({ length: totalChunks }, () => 'idle');
            setChunkStates(chunkStatesRef.current);
            setBytesLoaded(0);
            setCurrentChunkIndex(0);
            scheduledUntilChunkRef.current = -1;
            bufferedUntilSecRef.current = startSec;
            pausedAtSecRef.current = startSec;
            playAnchorSongSecRef.current = startSec;
            setCurrentTime(startSec);

            trackRef.current = track;
            setCurrentTrack(track);
            isPlayingRef.current = true;
            setIsPlaying(true);

            // Non-blocking unique-per-user play count tracking on backend.
            void fetch(`/tracks/${track.uuid}/plays`, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': readXSRFToken(),
                },
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((data: { play_count?: number } | null) => {
                    if (data && typeof data.play_count === 'number') {
                        const count = data.play_count;
                        setPlayCountOverrides((prev) => ({ ...prev, [track.id]: count }));
                    }
                })
                .catch(() => {});

            syncPlaybackProgress(track, startSec, true);

            const isWav = !track.audio_mime || track.audio_mime.includes('wav');
            if (isWav) {
                modeRef.current = 'wav';
                void startWAVPlayback(track, startSec, session);
            } else {
                void startMSEOrNativePlayback(track, startSec, session);
            }
        },
        [
            cancelNetworkFetches,
            setBufferingState,
            startMSEOrNativePlayback,
            startWAVPlayback,
            stopAllScheduledNodes,
            stopHtmlAudio,
            syncPlaybackProgress,
        ],
    );

    const togglePlayPause = useCallback(() => {
        const track = trackRef.current;
        if (!track) return;

        if (modeRef.current !== 'wav' && htmlAudioRef.current) {
            if (isPlayingRef.current) {
                htmlAudioRef.current.pause();
                pausedAtSecRef.current = htmlAudioRef.current.currentTime;
                isPlayingRef.current = false;
                setIsPlaying(false);
                syncPlaybackProgress(track, pausedAtSecRef.current, true);
            } else {
                isPlayingRef.current = true;
                setIsPlaying(true);
                void htmlAudioRef.current.play().catch(() => {});
            }
            return;
        }

        if (isPlayingRef.current) {
            const ctx = audioCtxRef.current;
            const elapsed =
                !bufferingRef.current && scheduledUntilChunkRef.current >= 0 && ctx
                    ? Math.max(0, ctx.currentTime - playAnchorCtxTimeRef.current)
                    : 0;
            pausedAtSecRef.current = Math.min(track.duration_seconds, playAnchorSongSecRef.current + elapsed);
            setCurrentTime(pausedAtSecRef.current);

            isPlayingRef.current = false;
            setIsPlaying(false);
            setBufferingState(false);
            sessionRef.current++;
            cancelNetworkFetches();
            stopAllScheduledNodes();
            scheduledUntilChunkRef.current = -1;
            syncPlaybackProgress(track, pausedAtSecRef.current, true);
        } else {
            const session = ++sessionRef.current;
            cancelNetworkFetches();
            isPlayingRef.current = true;
            setIsPlaying(true);
            void startWAVPlayback(track, pausedAtSecRef.current, session);
        }
    }, [cancelNetworkFetches, setBufferingState, startWAVPlayback, stopAllScheduledNodes, syncPlaybackProgress]);

    const seekInternal = useCallback(
        (seconds: number, forcedChunk?: number) => {
            const track = trackRef.current;
            if (!track) return;

            const clamped = Math.max(0, Math.min(Math.max(0.05, track.duration_seconds - 0.05), seconds));
            pausedAtSecRef.current = clamped;
            playAnchorSongSecRef.current = clamped;
            if (audioCtxRef.current) {
                playAnchorCtxTimeRef.current = audioCtxRef.current.currentTime;
            }
            setCurrentTime(clamped);
            syncPlaybackProgress(track, clamped, true);

            if (modeRef.current === 'mse' && htmlAudioRef.current) {
                const audio = htmlAudioRef.current;
                const chunkSize = track.chunk_size || 65536;
                const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
                const durationSec = Math.max(0.1, track.duration_seconds);
                const id3Offset = id3OffsetBytesRef.current;
                const audioLen = Math.max(1, track.file_size - id3Offset);
                const targetByte = id3Offset + Math.floor((clamped / durationSec) * audioLen);
                const targetChunk =
                    typeof forcedChunk === 'number'
                        ? Math.min(totalChunks - 1, Math.max(0, forcedChunk))
                        : Math.min(totalChunks - 1, Math.max(0, Math.floor(targetByte / chunkSize)));

                const bufferedRange = getBufferedRangeAt(audio.buffered, clamped);
                if (bufferedRange && clamped <= bufferedRange[1] - 0.1) {
                    audio.currentTime = clamped;
                    setCurrentChunkIndex(targetChunk);
                    return;
                }

                const session = ++sessionRef.current;
                cancelNetworkFetches();
                stopHtmlAudio();
                void startMSEOrNativePlayback(track, clamped, session, isPlayingRef.current, targetChunk);
                return;
            }

            if (modeRef.current === 'native' && htmlAudioRef.current) {
                const audio = htmlAudioRef.current;
                const chunkSize = track.chunk_size || 65536;
                const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
                const durationSec = Math.max(0.1, track.duration_seconds);
                const targetChunk =
                    typeof forcedChunk === 'number'
                        ? Math.min(totalChunks - 1, Math.max(0, forcedChunk))
                        : Math.min(totalChunks - 1, Math.max(0, Math.floor((clamped / durationSec) * totalChunks)));
                setCurrentChunkIndex(targetChunk);
                if (audio.readyState >= 1) {
                    audio.currentTime = clamped;
                } else {
                    const session = ++sessionRef.current;
                    stopHtmlAudio();
                    void startNativeRangePlayback(track, clamped, session, isPlayingRef.current);
                }
                return;
            }

            const session = ++sessionRef.current;
            cancelNetworkFetches();
            stopAllScheduledNodes();
            scheduledUntilChunkRef.current = -1;
            bufferedUntilSecRef.current = clamped;

            if (isPlayingRef.current) {
                void startWAVPlayback(track, clamped, session, forcedChunk);
            } else {
                // Immediately fetch the single target chunk for the skipped position even while paused.
                void prefetchPausedWAVChunk(track, clamped, session, forcedChunk);
            }
        },
        [
            cancelNetworkFetches,
            prefetchPausedWAVChunk,
            startMSEOrNativePlayback,
            startNativeRangePlayback,
            startWAVPlayback,
            stopAllScheduledNodes,
            stopHtmlAudio,
        ],
    );

    const seekTo = useCallback(
        (seconds: number) => {
            seekInternal(seconds);
        },
        [seekInternal],
    );

    const seekToChunk = useCallback(
        (chunkIndex: number) => {
            const track = trackRef.current;
            if (!track) return;
            const chunkSize = track.chunk_size || 65536;
            const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
            const idx = Math.min(totalChunks - 1, Math.max(0, Math.floor(chunkIndex)));

            let targetSec = 0;
            if (modeRef.current === 'wav') {
                const fmt = wavFormatRef.current;
                const frameBytes = Math.max(2, fmt.channels * (fmt.bitsPerSample / 8));
                const pcmOffset = Math.max(0, idx * chunkSize - fmt.dataOffset);
                targetSec = idx === 0 ? 0 : pcmOffset / (fmt.sampleRate * frameBytes) + 0.01;
            } else {
                const id3Offset = id3OffsetBytesRef.current;
                const audioLen = Math.max(1, track.file_size - id3Offset);
                const bytePos = Math.max(id3Offset, idx * chunkSize);
                targetSec =
                    idx === 0 || bytePos <= id3Offset
                        ? 0
                        : ((bytePos - id3Offset) / audioLen) * track.duration_seconds + 0.01;
            }

            seekInternal(targetSec, idx);
        },
        [seekInternal],
    );

    const playNext = useCallback(() => {
        const track = trackRef.current;
        const q = queueRef.current;
        if (!track || q.length === 0) return;
        const idx = q.findIndex((t) => t.id === track.id);
        const next = q[(idx + 1) % q.length];
        if (next) playTrackInternal(next);
    }, [playTrackInternal]);

    const playPrevious = useCallback(() => {
        const track = trackRef.current;
        const q = queueRef.current;
        if (!track || q.length === 0) return;
        const idx = q.findIndex((t) => t.id === track.id);
        const prev = q[(idx - 1 + q.length) % q.length];
        if (prev) playTrackInternal(prev);
    }, [playTrackInternal]);

    const setVolume = useCallback(
        (vol: number) => {
            const clamped = Math.max(0, Math.min(1, vol));
            setVolumeState(clamped);
            if (clamped > 0 && muted) setMuted(false);
            if (gainNodeRef.current) gainNodeRef.current.gain.value = clamped;
            if (htmlAudioRef.current) htmlAudioRef.current.volume = clamped;
        },
        [muted],
    );

    const toggleMute = useCallback(() => {
        setMuted((prev) => {
            const next = !prev;
            if (gainNodeRef.current) gainNodeRef.current.gain.value = next ? 0 : volume;
            if (htmlAudioRef.current) htmlAudioRef.current.volume = next ? 0 : volume;
            return next;
        });
    }, [volume]);

    const clearChunkLog = useCallback(() => setChunkEvents([]), []);

    const updateQueue = useCallback((updater: Track[] | ((prev: Track[]) => Track[])) => {
        setQueue((prev) => {
            const next = typeof updater === 'function' ? updater(prev) : updater;
            queueRef.current = next;
            return next;
        });
    }, []);

    const removeFromQueue = useCallback((trackUuid: string) => {
        setQueue((prev) => {
            const next = prev.filter((t) => t.uuid !== trackUuid);
            queueRef.current = next;
            return next;
        });
    }, []);

    // Buffer-time driven chunk loader: loads ONLY the next chunk when remaining buffered audio nears buffer threshold.
    useEffect(() => {
        let raf = 0;
        const tick = () => {
            const track = trackRef.current;
            if (isPlayingRef.current && track) {
                if (modeRef.current === 'wav' && audioCtxRef.current) {
                    if (bufferingRef.current || scheduledUntilChunkRef.current < 0) {
                        raf = requestAnimationFrame(tick);
                        return;
                    }
                    const elapsed = Math.max(0, audioCtxRef.current.currentTime - playAnchorCtxTimeRef.current);
                    const songPos = Math.min(track.duration_seconds, playAnchorSongSecRef.current + elapsed);
                    setCurrentTime(songPos);
                    syncPlaybackProgress(track, songPos);

                    const chunkSize = track.chunk_size || 65536;
                    const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
                    const nextIdx = scheduledUntilChunkRef.current + 1;
                    const bufferSecs = track.buffer_seconds || 2;
                    const leadTime = Math.min(0.9, Math.max(0.25, bufferSecs * 0.35));
                    const remainingBuffered = bufferedUntilSecRef.current - songPos;

                    if (
                        scheduledUntilChunkRef.current >= 0 &&
                        nextIdx < totalChunks &&
                        remainingBuffered <= leadTime &&
                        !loadingNextRef.current
                    ) {
                        const session = sessionRef.current;
                        if (!abortRef.current) abortRef.current = new AbortController();
                        const signal = abortRef.current.signal;
                        loadingNextRef.current = true;

                        void ensureDecodedChunk(track, nextIdx, session, signal)
                            .then((entry) => {
                                if (!entry || session !== sessionRef.current || !isPlayingRef.current) return;
                                scheduleSingleWAVChunk(track, nextIdx, entry, songPos, false, session);
                            })
                            .finally(() => {
                                loadingNextRef.current = false;
                            });
                    }
                } else if (modeRef.current === 'native' && htmlAudioRef.current) {
                    const pos = htmlAudioRef.current.currentTime;
                    setCurrentTime(pos);
                    syncPlaybackProgress(track, pos);
                    const chunkSize = track.chunk_size || 65536;
                    const totalChunks = Math.max(1, Math.ceil(track.file_size / chunkSize));
                    const approxIdx = Math.min(
                        totalChunks - 1,
                        Math.max(0, Math.floor((pos / Math.max(0.1, track.duration_seconds)) * totalChunks)),
                    );
                    setCurrentChunkIndex(approxIdx);
                }
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [ensureDecodedChunk, scheduleSingleWAVChunk]);

    useEffect(() => {
        return () => {
            cancelNetworkFetches();
            stopAllScheduledNodes();
            stopHtmlAudio();
            if (audioCtxRef.current) {
                void audioCtxRef.current.close();
            }
        };
    }, [cancelNetworkFetches, stopAllScheduledNodes, stopHtmlAudio]);

    const value = useMemo<PlayerContextValue>(
        () => ({
            currentTrack,
            queue,
            isPlaying,
            isBuffering,
            currentTime,
            duration: currentTrack?.duration_seconds ?? 0,
            volume,
            muted,
            chunkStates,
            currentChunkIndex,
            bytesLoaded,
            chunkEvents,
            playCountOverrides,
            inspectorOpen,
            setInspectorOpen,
            playTrack: playTrackInternal,
            updateQueue,
            removeFromQueue,
            togglePlayPause,
            playNext,
            playPrevious,
            seekTo,
            seekToChunk,
            setVolume,
            toggleMute,
            clearChunkLog,
        }),
        [
            bytesLoaded,
            chunkEvents,
            chunkStates,
            clearChunkLog,
            currentChunkIndex,
            currentTime,
            currentTrack,
            inspectorOpen,
            isBuffering,
            isPlaying,
            muted,
            playCountOverrides,
            playNext,
            playPrevious,
            playTrackInternal,
            queue,
            removeFromQueue,
            seekTo,
            seekToChunk,
            setVolume,
            toggleMute,
            togglePlayPause,
            updateQueue,
            volume,
        ],
    );

    return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function useChunkedPlayer() {
    const ctx = useContext(PlayerContext);
    if (!ctx) {
        throw new Error('useChunkedPlayer must be used within PlayerProvider');
    }
    return ctx;
}
