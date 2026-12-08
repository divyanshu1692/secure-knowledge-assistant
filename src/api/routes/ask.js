import { runAsk } from "../../agent/ask.js";

export function registerAskRoutes(app) {
  app.post("/ask", async (req, res, next) => {
    try {
      const question = req.body?.question;
      if (typeof question !== "string" || !question.trim()) {
        res.status(400).json({ error: "invalid_request", message: "question is required" });
        return;
      }

      const result = await runAsk(req.team, question);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });
}