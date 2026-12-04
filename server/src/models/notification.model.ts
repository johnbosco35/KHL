import type { Document } from "mongodb";
import { collection, type Db } from "../config/db.js";
import { iso } from "./types.js";

export type AdminNotificationType =
  "customer_registered" | "order_placed" | "payment_submitted" | "review_submitted";

export type AdminNotification = {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  href: string;
  createdAt: string;
  readAt: string | null;
};

type NotificationDoc = Document &
  Omit<AdminNotification, "createdAt" | "readAt"> & {
    createdAt: Date;
    readAt: Date | null;
  };

const notifications = () => collection<NotificationDoc>("admin_notifications");
const toNotification = (n: NotificationDoc): AdminNotification => ({
  id: n.id,
  type: n.type,
  title: n.title,
  message: n.message,
  href: n.href,
  createdAt: iso(n.createdAt),
  readAt: n.readAt ? iso(n.readAt) : null,
});

export const NotificationModel = {
  async list(limit = 100): Promise<AdminNotification[]> {
    const rows = await notifications().find().sort({ createdAt: -1 }).limit(limit).toArray();
    return rows.map(toNotification);
  },
  async unreadCount(): Promise<number> {
    return notifications().countDocuments({ readAt: null });
  },
  async create(
    notification: Pick<AdminNotification, "id" | "type" | "title" | "message" | "href">,
    db?: Db,
  ): Promise<void> {
    await notifications().insertOne(
      { ...notification, createdAt: new Date(), readAt: null },
      db ? { session: db } : {},
    );
  },
  async markRead(id: string): Promise<AdminNotification | null> {
    const updated = await notifications().findOneAndUpdate(
      { id, readAt: null },
      { $set: { readAt: new Date() } },
      { returnDocument: "after" },
    );
    if (updated) return toNotification(updated);
    const existing = await notifications().findOne({ id });
    return existing ? toNotification(existing) : null;
  },
  async markAllRead(): Promise<void> {
    await notifications().updateMany({ readAt: null }, { $set: { readAt: new Date() } });
  },
};
