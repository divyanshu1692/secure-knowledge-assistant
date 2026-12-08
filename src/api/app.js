import express from "express";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import { logger } from "../config/logger.js";
import { createAuthenticate } from "./middleware/authenticate.js";
import { registerAskRoutes } from "./routes/ask.js";

export function createApp({ mountAsk = true } = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          method: req.method,
          url: req.url?.split("?")[0]
        };
      },
      res(res) {
        return { statusCode: res.statusCode };
      }
    }
  }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "healthy",
      service: "secure-knowledge-assistant-api"
    });
  });

  if (mountAsk) {
    const protectedApi = express.Router();
    protectedApi.use(createAuthenticate());
    registerAskRoutes(protectedApi);
    app.use(protectedApi);
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    logger.error({ message: error.message }, "Unhandled API error");
    res.status(500).json({ error: "internal_error" });
  });

  return app;
}