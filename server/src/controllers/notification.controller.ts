import type { Request, Response } from "express";
import { NotificationModel } from "../models/notification.model.js";
import { notFound } from "../utils/http-error.js";
import { param } from "../utils/params.js";

export const NotificationController = {
  async list(_req: Request, res: Response) {
    const [notifications, unreadCount] = await Promise.all([
      NotificationModel.list(),
      NotificationModel.unreadCount(),
    ]);
    res.json({ notifications, unreadCount });
  },
  async markRead(req: Request, res: Response) {
    const notification = await NotificationModel.markRead(param(req, "id"));
    if (!notification) throw notFound("Notification not found.");
    res.json({ notification });
  },
  async markAllRead(_req: Request, res: Response) {
    await NotificationModel.markAllRead();
    res.json({ ok: true });
  },
};
