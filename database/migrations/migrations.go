package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_sessions_table", Run: createSessionsTable},
	{Name: "0001_01_01_000002_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000003_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_26_000001_create_tracks_table", Run: createTracksTable},
	{Name: "2026_12_26_000002_create_playlists_table", Run: createPlaylistsTable},
	{Name: "2026_12_26_000003_create_playlist_track_table", Run: createPlaylistTrackTable},
	{Name: "2026_12_26_000004_add_media_metadata_to_tracks_table", Run: addMediaMetadataToTracksTable},
	{Name: "2026_12_26_000005_create_roles_and_permissions_tables", Run: createRolesAndPermissionsTables},
	{Name: "2026_12_26_000006_add_role_id_to_users_table", Run: addRoleIDToUsersTable},
	{Name: "2026_12_26_000007_create_genres_table", Run: createGenresTable},
	{Name: "2026_12_26_000008_add_ownership_and_public_to_playlists_table", Run: addOwnershipAndPublicToPlaylistsTable},
	{Name: "2026_12_26_000009_create_track_user_plays_table", Run: createTrackUserPlaysTable},
	{Name: "2026_12_26_000010_add_uuid_and_artwork_to_tracks_and_playlists", Run: addUUIDAndArtworkToTracksAndPlaylists},
	{Name: "2026_12_27_000001_add_recommendation_metadata_and_listening_tables", Run: addRecommendationMetadataAndListeningTables},
	{Name: "2026_12_27_000002_create_user_preference_profile_tables", Run: createUserPreferenceProfileTables},
	{Name: "2026_12_27_000003_create_track_similarities_table", Run: createTrackSimilaritiesTable},
	{Name: "2026_12_27_000004_create_recommendation_batches_table", Run: createRecommendationBatchesTables},
	{Name: "2026_12_27_000005_create_track_cooccurrences_table", Run: createTrackCooccurrencesTable},
	{Name: "2026_12_27_000006_create_recommendation_analytics_events_table", Run: createRecommendationAnalyticsEventsTable},
	{Name: "2026_12_27_000007_grant_personal_playlist_crud_to_user_role", Run: grantPersonalPlaylistCRUDToUserRole},
}
