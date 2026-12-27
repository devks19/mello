package entity

type PermissionDefinition struct {
	Key         string
	Name        string
	Module      string
	Description string
}

type RoleTemplate struct {
	Slug        string
	Name        string
	Description string
	IsSystem    bool
	Permissions []string
}

var PermissionCatalog = []PermissionDefinition{
	{Key: "library.view", Name: "Browse Music Library", Module: "Library & Playback", Description: "View tracks, albums, and search the catalog."},
	{Key: "tracks.stream", Name: "Stream Audio Chunks", Module: "Library & Playback", Description: "Play songs and stream bounded HTTP 206 audio chunks."},
	{Key: "playlists.view", Name: "View Playlists", Module: "Playlists", Description: "Browse playlists and inspect track listings."},
	{Key: "playlists.create", Name: "Create Playlists", Module: "Playlists", Description: "Create new custom playlists."},
	{Key: "playlists.update", Name: "Edit & Curate Playlists", Module: "Playlists", Description: "Rename playlists and add or remove tracks."},
	{Key: "playlists.delete", Name: "Delete Playlists", Module: "Playlists", Description: "Delete existing playlists."},
	{Key: "admin.access", Name: "Access Admin Settings", Module: "Admin Settings & Catalog", Description: "View Admin Settings in the sidebar and open /admin."},
	{Key: "tracks.upload", Name: "Upload Tracks", Module: "Admin Settings & Catalog", Description: "Access Track Uploads and upload audio, cover art, and buffer periods."},
	{Key: "tracks.update", Name: "Edit Tracks & Buffer", Module: "Admin Settings & Catalog", Description: "Update track metadata and per-song chunk buffer seconds."},
	{Key: "tracks.delete", Name: "Delete Tracks", Module: "Admin Settings & Catalog", Description: "Remove tracks and stored audio files from the catalog."},
	{Key: "genres.manage", Name: "Customize Genres", Module: "Admin Settings & Catalog", Description: "Create, edit, and delete music genres available in track uploads."},
	{Key: "public_playlists.manage", Name: "Manage Public Playlists", Module: "Admin Settings & Catalog", Description: "Create, edit, and delete catalog playlists displayed on every user's home feed."},
	{Key: "artwork.manage", Name: "View Artwork Cache", Module: "Artwork & Caching", Description: "Access the Album Art Cache settings page."},
	{Key: "artwork.prewarm", Name: "Pre-warm Artwork Cache", Module: "Artwork & Caching", Description: "Run concurrent Go workers to pre-warm cached album art variants."},
	{Key: "stream_lab.view", Name: "Stream Lab & Diagnostics", Module: "Testing & Diagnostics", Description: "Show the Stream Lab toggle, live chunk map, and telemetry testing tools."},
	{Key: "roles.view", Name: "View Roles & Users", Module: "Access Control", Description: "Inspect roles, permission matrices, and user role assignments."},
	{Key: "roles.manage", Name: "Customize Roles & Permissions", Module: "Access Control", Description: "Create/delete roles, toggle role permissions, and assign user roles."},
}

var DefaultRoles = []RoleTemplate{
	{
		Slug:        "admin",
		Name:        "Administrator",
		Description: "Full unrestricted access to every module, Admin Settings, Stream Lab diagnostics, and RBAC management.",
		IsSystem:    true,
		Permissions: AllPermissionKeys(),
	},
	{
		Slug:        "moderator",
		Name:        "Moderator",
		Description: "Full catalog playback and playlist moderation. Admin Settings and Stream Lab testing tools are hidden.",
		IsSystem:    true,
		Permissions: []string{"library.view", "tracks.stream", "playlists.view", "playlists.create", "playlists.update", "playlists.delete"},
	},
	{
		Slug:        "user",
		Name:        "User",
		Description: "Standard listener access with full CRUD over their own profile playlists. Admin Settings and Stream Lab are hidden.",
		IsSystem:    true,
		Permissions: []string{"library.view", "tracks.stream", "playlists.view", "playlists.create", "playlists.update", "playlists.delete"},
	},
}

var GuestPermissions = []string{"library.view", "tracks.stream", "playlists.view"}

func AllPermissionKeys() []string {
	keys := make([]string, len(PermissionCatalog))
	for i, p := range PermissionCatalog {
		keys[i] = p.Key
	}
	return keys
}
