package media

import (
	"bytes"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"hash/fnv"
	"image"
	"image/color"
	_ "image/gif"
	_ "image/jpeg"
	"image/png"
	"io"
	"math"
	"strconv"
	"strings"
)

const (
	SampleRate    = 22050
	Channels      = 2
	BitsPerSample = 16
	FrameBytes    = Channels * (BitsPerSample / 8)
	WAVHeaderSize = 44
	DefaultChunk  = 64 * 1024 // 65,536 bytes (divisible by 4-byte stereo frame)
)

type TrackSpec struct {
	Seed            string
	BPM             int
	DurationSeconds int
	WaveformBars    int
}

type WAVInfo struct {
	SampleRate      int
	Channels        int
	BitsPerSample   int
	ByteRate        int
	DataOffset      int64
	DataSize        int64
	DurationSeconds int
	Waveform        []int
}

func ComputeChunkSize(fileSize int64, durationSeconds, bufferSeconds, byteRate int) int {
	if bufferSeconds <= 0 {
		bufferSeconds = 2
	}

	var target int64
	if byteRate > 0 {
		target = int64(byteRate) * int64(bufferSeconds)
	} else {
		dur := max(1, durationSeconds)
		bytesPerSec := fileSize / int64(dur)
		target = bytesPerSec * int64(bufferSeconds)
	}

	if target < 16*1024 {
		target = 16 * 1024
	}
	if fileSize > 0 && target > fileSize {
		target = fileSize
	}

	// Align to 4-byte stereo 16-bit PCM frame boundaries so WAV chunks never split samples.
	aligned := (target / FrameBytes) * FrameBytes
	if aligned < 16*1024 && fileSize >= 16*1024 {
		aligned = 16 * 1024
	}
	if aligned <= 0 {
		return DefaultChunk
	}
	return int(aligned)
}

func InspectWAV(r io.ReadSeeker) (WAVInfo, error) {
	if _, err := r.Seek(0, io.SeekStart); err != nil {
		return WAVInfo{}, err
	}

	var riff [12]byte
	if _, err := io.ReadFull(r, riff[:]); err != nil {
		return WAVInfo{}, fmt.Errorf("media: reading RIFF header: %w", err)
	}
	if string(riff[0:4]) != "RIFF" || string(riff[8:12]) != "WAVE" {
		return WAVInfo{}, errors.New("media: not a RIFF/WAVE file")
	}

	var info WAVInfo
	var hasFmt, hasData bool

	for {
		var chunkHdr [8]byte
		if _, err := io.ReadFull(r, chunkHdr[:]); err != nil {
			if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
				break
			}
			return WAVInfo{}, err
		}
		chunkID := string(chunkHdr[0:4])
		chunkLen := int64(binary.LittleEndian.Uint32(chunkHdr[4:8]))

		switch chunkID {
		case "fmt ":
			fmtBuf := make([]byte, max(16, chunkLen))
			if _, err := io.ReadFull(r, fmtBuf[:chunkLen]); err != nil {
				return WAVInfo{}, err
			}
			if chunkLen >= 16 {
				info.Channels = int(binary.LittleEndian.Uint16(fmtBuf[2:4]))
				info.SampleRate = int(binary.LittleEndian.Uint32(fmtBuf[4:8]))
				info.ByteRate = int(binary.LittleEndian.Uint32(fmtBuf[8:12]))
				info.BitsPerSample = int(binary.LittleEndian.Uint16(fmtBuf[14:16]))
				hasFmt = true
			}
		case "data":
			offset, err := r.Seek(0, io.SeekCurrent)
			if err != nil {
				return WAVInfo{}, err
			}
			info.DataOffset = offset
			info.DataSize = chunkLen
			hasData = true
			if _, err := r.Seek(chunkLen, io.SeekCurrent); err != nil {
				return WAVInfo{}, err
			}
		default:
			if _, err := r.Seek(chunkLen, io.SeekCurrent); err != nil {
				return WAVInfo{}, err
			}
		}

		if chunkLen%2 == 1 {
			_, _ = r.Seek(1, io.SeekCurrent)
		}
		if hasFmt && hasData {
			break
		}
	}

	if !hasFmt || !hasData || info.ByteRate <= 0 {
		return WAVInfo{}, errors.New("media: incomplete WAV metadata")
	}

	info.DurationSeconds = max(1, int(math.Round(float64(info.DataSize)/float64(info.ByteRate))))
	info.Waveform = extractWAVWaveform(r, info, 64)
	return info, nil
}

func extractWAVWaveform(r io.ReadSeeker, info WAVInfo, bars int) []int {
	if info.BitsPerSample != 16 || info.Channels <= 0 {
		return DefaultWaveform(fmt.Sprintf("%d-%d", info.SampleRate, info.DataSize), bars)
	}

	frameSize := int64(info.Channels * 2)
	totalFrames := info.DataSize / frameSize
	if totalFrames <= 0 {
		return DefaultWaveform("empty", bars)
	}

	waveform := make([]int, bars)
	framesPerBar := max(1, totalFrames/int64(bars))
	sampleBuf := make([]byte, 4096)

	for i := range bars {
		barStart := info.DataOffset + int64(i)*framesPerBar*frameSize
		if _, err := r.Seek(barStart, io.SeekStart); err != nil {
			waveform[i] = 40
			continue
		}
		n, _ := r.Read(sampleBuf)
		peak := 0.0
		for off := 0; off+1 < n; off += int(frameSize) {
			v := int16(binary.LittleEndian.Uint16(sampleBuf[off : off+2]))
			amp := math.Abs(float64(v)) / 32768.0
			if amp > peak {
				peak = amp
			}
		}
		waveform[i] = max(16, min(100, int(math.Round(peak*100))))
	}

	return waveform
}

func DefaultWaveform(seed string, bars int) []int {
	if bars <= 0 {
		bars = 64
	}
	h := fnv.New64a()
	_, _ = h.Write([]byte(seed))
	s := h.Sum64()

	out := make([]int, bars)
	for i := range bars {
		phase := float64(i)*0.35 + float64((s>>uint(i%24))&0xff)/40.0
		val := 55 + 32*math.Sin(phase) + 12*math.Cos(phase*2.3)
		out[i] = max(18, min(100, int(math.Round(val))))
	}
	return out
}

func ResizeCoverPNG(src []byte, size int) ([]byte, string, error) {
	if size <= 0 {
		size = 400
	}

	decoded, _, err := image.Decode(bytes.NewReader(src))
	if err != nil {
		return nil, "", fmt.Errorf("media: decoding uploaded cover art: %w", err)
	}

	bounds := decoded.Bounds()
	srcW := bounds.Dx()
	srcH := bounds.Dy()
	if srcW <= 0 || srcH <= 0 {
		return nil, "", errors.New("media: empty cover art dimensions")
	}

	// Center-crop to a square before resizing.
	crop := min(srcW, srcH)
	cropX0 := bounds.Min.X + (srcW-crop)/2
	cropY0 := bounds.Min.Y + (srcH-crop)/2

	dst := image.NewRGBA(image.Rect(0, 0, size, size))
	for y := range size {
		sy := float64(cropY0) + (float64(y)+0.5)*float64(crop)/float64(size) - 0.5
		y0 := max(cropY0, min(cropY0+crop-1, int(math.Floor(sy))))
		y1 := max(cropY0, min(cropY0+crop-1, y0+1))
		wy := sy - float64(y0)
		if wy < 0 {
			wy = 0
		}

		for x := range size {
			sx := float64(cropX0) + (float64(x)+0.5)*float64(crop)/float64(size) - 0.5
			x0 := max(cropX0, min(cropX0+crop-1, int(math.Floor(sx))))
			x1 := max(cropX0, min(cropX0+crop-1, x0+1))
			wx := sx - float64(x0)
			if wx < 0 {
				wx = 0
			}

			c00 := color.NRGBAModel.Convert(decoded.At(x0, y0)).(color.NRGBA)
			c10 := color.NRGBAModel.Convert(decoded.At(x1, y0)).(color.NRGBA)
			c01 := color.NRGBAModel.Convert(decoded.At(x0, y1)).(color.NRGBA)
			c11 := color.NRGBAModel.Convert(decoded.At(x1, y1)).(color.NRGBA)

			r := bilerp(c00.R, c10.R, c01.R, c11.R, wx, wy)
			g := bilerp(c00.G, c10.G, c01.G, c11.G, wx, wy)
			b := bilerp(c00.B, c10.B, c01.B, c11.B, wx, wy)
			a := bilerp(c00.A, c10.A, c01.A, c11.A, wx, wy)
			dst.SetRGBA(x, y, color.RGBA{R: r, G: g, B: b, A: a})
		}
	}

	var out bytes.Buffer
	if err := png.Encode(&out, dst); err != nil {
		return nil, "", fmt.Errorf("media: encoding resized png: %w", err)
	}

	data := out.Bytes()
	sum := sha256.Sum256(data)
	etag := `"` + hex.EncodeToString(sum[:8]) + `"`
	return data, etag, nil
}

func bilerp(c00, c10, c01, c11 uint8, wx, wy float64) uint8 {
	top := float64(c00)*(1-wx) + float64(c10)*wx
	bot := float64(c01)*(1-wx) + float64(c11)*wx
	val := top*(1-wy) + bot*wy
	return uint8(max(0, min(255, math.Round(val))))
}

func GenerateWAV(spec TrackSpec) ([]byte, []int) {
	duration := spec.DurationSeconds
	if duration <= 0 {
		duration = 15
	}
	bpm := spec.BPM
	if bpm <= 0 {
		bpm = 110
	}
	bars := spec.WaveformBars
	if bars <= 0 {
		bars = 64
	}

	h := fnv.New64a()
	_, _ = h.Write([]byte(spec.Seed))
	rngSeed := h.Sum64()

	totalFrames := SampleRate * duration
	dataSize := totalFrames * FrameBytes
	buf := make([]byte, WAVHeaderSize+dataSize)

	copy(buf[0:4], "RIFF")
	binary.LittleEndian.PutUint32(buf[4:8], uint32(36+dataSize))
	copy(buf[8:12], "WAVE")
	copy(buf[12:16], "fmt ")
	binary.LittleEndian.PutUint32(buf[16:20], 16)
	binary.LittleEndian.PutUint16(buf[20:22], 1) // PCM
	binary.LittleEndian.PutUint16(buf[22:24], Channels)
	binary.LittleEndian.PutUint32(buf[24:28], SampleRate)
	binary.LittleEndian.PutUint32(buf[28:32], SampleRate*FrameBytes)
	binary.LittleEndian.PutUint16(buf[32:34], FrameBytes)
	binary.LittleEndian.PutUint16(buf[34:36], BitsPerSample)
	copy(buf[36:40], "data")
	binary.LittleEndian.PutUint32(buf[40:44], uint32(dataSize))

	scales := [][]int{
		{48, 51, 55, 58, 60, 63, 67, 70}, // C minor pentatonic
		{45, 48, 52, 55, 57, 60, 64, 67}, // A minor pentatonic
		{50, 54, 57, 61, 62, 66, 69, 73}, // D major pentatonic
		{53, 56, 60, 63, 65, 68, 72, 75}, // F minor pentatonic
	}
	scale := scales[int(rngSeed%uint64(len(scales)))]
	chordOffsets := []int{0, 2, 4, 3}

	beatDur := 60.0 / float64(bpm)
	stepDur := beatDur / 2.0
	barPeaks := make([]float64, bars)
	framesPerBar := totalFrames / bars
	if framesPerBar < 1 {
		framesPerBar = 1
	}

	fadeInFrames := float64(SampleRate) * 0.25
	fadeOutFrames := float64(SampleRate) * 0.8

	for i := range totalFrames {
		t := float64(i) / float64(SampleRate)
		stepIdx := int(t / stepDur)
		stepTime := t - float64(stepIdx)*stepDur
		beatIdx := int(t / beatDur)
		beatTime := t - float64(beatIdx)*beatDur
		chordIdx := (beatIdx / 4) % len(chordOffsets)

		root := scale[chordOffsets[chordIdx]]
		third := scale[(chordOffsets[chordIdx]+2)%len(scale)]
		fifth := scale[(chordOffsets[chordIdx]+4)%len(scale)]

		padEnv := 0.22 + 0.08*math.Sin(2*math.Pi*t/beatDur)
		pad := (math.Sin(2*math.Pi*midiToFreq(root)*t) +
			0.75*math.Sin(2*math.Pi*midiToFreq(third)*t) +
			0.65*math.Sin(2*math.Pi*midiToFreq(fifth)*t)) * 0.14 * padEnv

		bassFreq := midiToFreq(root - 12)
		bassEnv := math.Exp(-beatTime * 3.5)
		bass := math.Sin(2*math.Pi*bassFreq*t) * 0.28 * (0.4 + 0.6*bassEnv)

		arpPattern := (stepIdx*3 + int(rngSeed%5)) % len(scale)
		arpFreq := midiToFreq(scale[arpPattern] + 12)
		arpEnv := math.Exp(-stepTime * 9.0)
		arpL := math.Sin(2*math.Pi*arpFreq*t) * 0.22 * arpEnv
		arpR := math.Sin(2*math.Pi*arpFreq*(t+0.004)) * 0.22 * arpEnv

		kick := 0.0
		if beatTime < 0.18 {
			kickFreq := 120.0*math.Exp(-beatTime*26.0) + 42.0
			kick = math.Sin(2*math.Pi*kickFreq*beatTime) * math.Exp(-beatTime*18.0) * 0.28
		}

		env := 1.0
		if float64(i) < fadeInFrames {
			env = float64(i) / fadeInFrames
		} else if rem := float64(totalFrames - 1 - i); rem < fadeOutFrames {
			env = rem / fadeOutFrames
		}

		left := math.Tanh((pad+bass+arpL+kick)*env) * 0.85
		right := math.Tanh((pad+bass+arpR+kick)*env) * 0.85

		lSample := int16(left * 32767)
		rSample := int16(right * 32767)

		off := WAVHeaderSize + i*FrameBytes
		binary.LittleEndian.PutUint16(buf[off:off+2], uint16(lSample))
		binary.LittleEndian.PutUint16(buf[off+2:off+4], uint16(rSample))

		barIdx := min(i/framesPerBar, bars-1)
		amp := (math.Abs(left) + math.Abs(right)) * 0.5
		if amp > barPeaks[barIdx] {
			barPeaks[barIdx] = amp
		}
	}

	waveform := make([]int, bars)
	for i, peak := range barPeaks {
		val := int(math.Round(peak * 100))
		waveform[i] = max(16, min(100, val))
	}

	return buf, waveform
}

func GenerateArtworkPNG(seed string, accentHex string, size int) ([]byte, string, error) {
	if size <= 0 {
		size = 400
	}

	accent := parseHexColor(accentHex)
	baseDark := color.RGBA{R: 12, G: 14, B: 24, A: 255}
	secondary := shiftHue(accent)

	h := fnv.New64a()
	_, _ = h.Write([]byte(seed))
	s := h.Sum64()

	cx1 := 0.28 + float64(s%35)/100.0
	cy1 := 0.25 + float64((s>>8)%35)/100.0
	cx2 := 0.72 - float64((s>>16)%30)/100.0
	cy2 := 0.72 - float64((s>>24)%30)/100.0
	ringPhase := float64((s>>32)%10) * 0.35

	img := image.NewRGBA(image.Rect(0, 0, size, size))
	fSize := float64(size)

	for y := range size {
		ny := float64(y) / fSize
		for x := range size {
			nx := float64(x) / fSize

			diag := (nx*0.6 + ny*0.8) / 1.4
			c := lerpColor(baseDark, darken(secondary, 0.45), diag)

			d1 := math.Hypot(nx-cx1, ny-cy1)
			glow1 := math.Exp(-d1 * d1 * 6.5)
			c = lerpColor(c, accent, glow1*0.85)

			d2 := math.Hypot(nx-cx2, ny-cy2)
			glow2 := math.Exp(-d2 * d2 * 5.0)
			c = lerpColor(c, secondary, glow2*0.65)

			dc := math.Hypot(nx-0.5, ny-0.5)
			if dc > 0.14 && dc < 0.44 {
				wave := math.Sin(dc*85.0 + ringPhase)
				if wave > 0.75 {
					c = lerpColor(c, color.RGBA{R: 255, G: 255, B: 255, A: 255}, 0.14)
				}
			}
			if dc < 0.11 && dc > 0.095 {
				c = lerpColor(c, color.RGBA{R: 255, G: 255, B: 255, A: 255}, 0.35)
			}
			if dc < 0.04 {
				c = lerpColor(c, baseDark, 0.75)
			}

			if y%4 == 0 {
				c = darken(c, 0.94)
			}

			img.SetRGBA(x, y, c)
		}
	}

	var out bytes.Buffer
	if err := png.Encode(&out, img); err != nil {
		return nil, "", fmt.Errorf("media: encoding png artwork: %w", err)
	}

	data := out.Bytes()
	sum := sha256.Sum256(data)
	etag := `"` + hex.EncodeToString(sum[:8]) + `"`

	return data, etag, nil
}

func HashSeed(parts ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(parts, "|")))
	return hex.EncodeToString(sum[:6])
}

func HashBytes(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:6])
}

func midiToFreq(note int) float64 {
	return 440.0 * math.Pow(2.0, float64(note-69)/12.0)
}

func parseHexColor(hexStr string) color.RGBA {
	clean := strings.TrimPrefix(strings.TrimSpace(hexStr), "#")
	if len(clean) != 6 {
		return color.RGBA{R: 244, G: 63, B: 94, A: 255}
	}
	v, err := strconv.ParseUint(clean, 16, 32)
	if err != nil {
		return color.RGBA{R: 244, G: 63, B: 94, A: 255}
	}

	return color.RGBA{
		R: uint8((v >> 16) & 0xff),
		G: uint8((v >> 8) & 0xff),
		B: uint8(v & 0xff),
		A: 255,
	}
}

func shiftHue(c color.RGBA) color.RGBA {
	return color.RGBA{
		R: uint8((int(c.B)*3 + int(c.G)) / 4),
		G: uint8((int(c.R)*2 + int(c.B)*2) / 4),
		B: uint8((int(c.G)*3 + int(c.R)) / 4),
		A: 255,
	}
}

func darken(c color.RGBA, factor float64) color.RGBA {
	return color.RGBA{
		R: uint8(float64(c.R) * factor),
		G: uint8(float64(c.G) * factor),
		B: uint8(float64(c.B) * factor),
		A: 255,
	}
}

func lerpColor(a, b color.RGBA, t float64) color.RGBA {
	t = max(0, min(1, t))
	return color.RGBA{
		R: uint8(float64(a.R)*(1-t) + float64(b.R)*t),
		G: uint8(float64(a.G)*(1-t) + float64(b.G)*t),
		B: uint8(float64(a.B)*(1-t) + float64(b.B)*t),
		A: 255,
	}
}
