import { Router } from 'express';
import {
  bootstrapFirstAdmin,
  createMatchAdmin,
  deleteChatAdmin,
  getAdminBootstrapStatus,
  getAdminOverview,
} from '../controllers/adminController.ts';
import { askMatchController } from '../controllers/askController.ts';
import { forgotPassword, login, logout, me, signup } from '../controllers/authController.ts';
import { getChatHistory, postChatMessage } from '../controllers/chatController.ts';
import { getMatchBalls, getMatchById, listMatches, simulateStep } from '../controllers/matchController.ts';
import {
  createPrediction,
  getGlobalLeaderboard,
  getMatchLeaderboard,
  getMyPredictions,
} from '../controllers/predictionController.ts';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';
import { createApiRateLimiter } from '../middleware/rateLimit.ts';

export const apiRouter = Router();

// Health check
apiRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Authentication
apiRouter.post('/auth/signup', createApiRateLimiter(30), asyncHandler(signup));
apiRouter.post('/auth/login', createApiRateLimiter(30), asyncHandler(login));
apiRouter.post('/auth/logout', asyncHandler(logout));
apiRouter.post('/auth/forgot-password', createApiRateLimiter(15), asyncHandler(forgotPassword));
apiRouter.get('/auth/me', requireAuth, asyncHandler(me));

// Matches & live feed
apiRouter.get('/matches', asyncHandler(listMatches));
apiRouter.get('/matches/:id', optionalAuth, asyncHandler(getMatchById));
apiRouter.get('/matches/:id/balls', asyncHandler(getMatchBalls));

// Predictions & Leaderboards
apiRouter.post('/matches/:id/predictions', requireAuth, asyncHandler(createPrediction));
apiRouter.get('/matches/:id/predictions/me', requireAuth, asyncHandler(getMyPredictions));
apiRouter.get('/matches/:id/leaderboard', optionalAuth, asyncHandler(getMatchLeaderboard));
apiRouter.get('/leaderboard', optionalAuth, asyncHandler(getGlobalLeaderboard));

// Real-time Fan Chat
apiRouter.get('/matches/:id/chat', asyncHandler(getChatHistory));
apiRouter.post('/matches/:id/chat', requireAuth, asyncHandler(postChatMessage));

// Grounded AI Ask the Match
apiRouter.post('/matches/:id/ask', createApiRateLimiter(30), asyncHandler(askMatchController));

// Admin-only Simulation & Management
apiRouter.post('/matches/:id/simulate', requireAuth, requireAdmin, asyncHandler(simulateStep));
apiRouter.get('/admin/status', asyncHandler(getAdminBootstrapStatus));
apiRouter.post('/admin/bootstrap', createApiRateLimiter(10), asyncHandler(bootstrapFirstAdmin));
apiRouter.get('/admin/overview', requireAuth, requireAdmin, asyncHandler(getAdminOverview));
apiRouter.delete('/admin/chat/:messageId', requireAuth, requireAdmin, asyncHandler(deleteChatAdmin));
apiRouter.post('/admin/matches', requireAuth, requireAdmin, asyncHandler(createMatchAdmin));
