package entity

import "app/models"

type APIResponse struct {
	IsError bool   `json:"isError"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}

type LastPlayedState struct {
	Track           models.Track `json:"track"`
	PositionSeconds float64      `json:"position_seconds"`
}

type CachedArtwork struct {
	Data    []byte `json:"data"`
	ETag    string `json:"etag"`
	Variant string `json:"variant"`
	Size    int    `json:"size"`
	Bytes   int    `json:"bytes"`
}

type AdminStats struct {
	TracksCount          int   `json:"tracks_count"`
	PlaylistsCount       int   `json:"playlists_count"`
	PublicPlaylistsCount int   `json:"public_playlists_count"`
	GenresCount          int   `json:"genres_count"`
	TotalAudioBytes      int64 `json:"total_audio_bytes"`
	AvgBufferSeconds     int   `json:"avg_buffer_seconds"`
	CustomArtworkCount   int   `json:"custom_artwork_count"`
	RolesCount           int   `json:"roles_count"`
	UsersCount           int   `json:"users_count"`
}

type GenreSeed struct {
	Name        string
	Description string
}

var DefaultGenres = []GenreSeed{
	{Name: "Synthwave", Description: "Analog arpeggios, retro-futuristic synths, and warm pads."},
	{Name: "Lo-Fi Chill", Description: "Dusty vinyl textures, relaxed drums, and study beats."},
	{Name: "Electronic", Description: "Modern bass design, modular sequences, and atmospheric grooves."},
	{Name: "Ambient", Description: "Spacious soundscapes and minimal harmonic textures."},
	{Name: "Jazzhop", Description: "Jazz chord progressions layered over boom-bap rhythms."},
	{Name: "House", Description: "Four-on-the-floor dancefloor rhythms and warm basslines."},
	{Name: "Indie Synth", Description: "Melodic indie songwriting driven by hardware synthesizers."},
	{Name: "Deep Focus", Description: "Steady instrumental flows tuned for concentration."},
	{Name: "Pop", Description: "Bright vocal hooks and upbeat contemporary arrangements."},
	{Name: "Hip-Hop", Description: "Heavy 808s, rhythmic flows, and sampled grooves."},
	{Name: "Rock", Description: "Driven guitars, live drums, and high-energy riffs."},
	{Name: "Classical", Description: "Orchestral, piano, and acoustic chamber compositions."},
}
