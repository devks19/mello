package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/entity"
	"app/repository"
	"app/service"
)

type Services struct {
	Config entity.RecommendationConfig

	Tracks         *repository.TrackRepository
	Playlists      *repository.PlaylistRepository
	Genres         *repository.GenreRepository
	RBACRepo       *repository.RBACRepository
	ListeningRepo  *repository.ListeningRepository
	TasteRepo      *repository.TasteRepository
	SimilarityRepo *repository.SimilarityRepository
	CollabRepo     *repository.CollaborativeRepository
	BatchRepo      *repository.RecommendationBatchRepository
	AnalyticsRepo  *repository.AnalyticsRepository

	RBAC                *service.RBACService
	Media               *service.MediaService
	Analytics           *service.AnalyticsService
	Listening           *service.ListeningService
	UserTaste           *service.UserTasteService
	ContentSimilarity   *service.ContentSimilarityService
	CollaborativeFilter *service.CollaborativeFilterService
	CandidateGenerator  *service.CandidateGeneratorService
	Ranking             *service.RecommendationRankingService
	Diversity           *service.DiversityService
	Engine              *service.RecommendationEngineService
	Catalog             *service.CatalogService
	Admin               *service.AdminService
}

func New(env *config.Env, app *laravel.App) Services {
	cfg := entity.DefaultRecommendationConfig()

	trackRepo := repository.NewTrackRepository()
	playlistRepo := repository.NewPlaylistRepository()
	genreRepo := repository.NewGenreRepository()
	rbacRepo := repository.NewRBACRepository()
	listeningRepo := repository.NewListeningRepository()
	tasteRepo := repository.NewTasteRepository()
	similarityRepo := repository.NewSimilarityRepository()
	collabRepo := repository.NewCollaborativeRepository()
	batchRepo := repository.NewRecommendationBatchRepository()
	analyticsRepo := repository.NewAnalyticsRepository()

	rbacSvc := service.NewRBACService(rbacRepo)
	mediaSvc := service.NewMediaService(trackRepo)
	analyticsSvc := service.NewAnalyticsService(analyticsRepo)
	listeningSvc := service.NewListeningService(listeningRepo, trackRepo, analyticsSvc, cfg)
	tasteSvc := service.NewUserTasteService(tasteRepo, listeningRepo, cfg)
	similaritySvc := service.NewContentSimilarityService(trackRepo, similarityRepo, tasteSvc, cfg)
	collabSvc := service.NewCollaborativeFilterService(collabRepo, cfg)
	candidateSvc := service.NewCandidateGeneratorService(trackRepo, playlistRepo, listeningRepo, similarityRepo, collabSvc, tasteSvc, cfg)
	rankingSvc := service.NewRecommendationRankingService(cfg)
	diversitySvc := service.NewDiversityService(cfg)
	engineSvc := service.NewRecommendationEngineService(batchRepo, candidateSvc, rankingSvc, diversitySvc, analyticsSvc, cfg)
	catalogSvc := service.NewCatalogService(trackRepo, playlistRepo, genreRepo, rbacSvc, mediaSvc, listeningSvc)
	adminSvc := service.NewAdminService(trackRepo, playlistRepo, genreRepo, rbacRepo, rbacSvc, catalogSvc)

	return Services{
		Config:              cfg,
		Tracks:              trackRepo,
		Playlists:           playlistRepo,
		Genres:              genreRepo,
		RBACRepo:            rbacRepo,
		ListeningRepo:       listeningRepo,
		TasteRepo:           tasteRepo,
		SimilarityRepo:      similarityRepo,
		CollabRepo:          collabRepo,
		BatchRepo:           batchRepo,
		AnalyticsRepo:       analyticsRepo,
		RBAC:                rbacSvc,
		Media:               mediaSvc,
		Analytics:           analyticsSvc,
		Listening:           listeningSvc,
		UserTaste:           tasteSvc,
		ContentSimilarity:   similaritySvc,
		CollaborativeFilter: collabSvc,
		CandidateGenerator:  candidateSvc,
		Ranking:             rankingSvc,
		Diversity:           diversitySvc,
		Engine:              engineSvc,
		Catalog:             catalogSvc,
		Admin:               adminSvc,
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
