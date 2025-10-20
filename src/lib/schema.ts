import { pgTable, text, timestamp, boolean, varchar, uuid, jsonb, pgEnum } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const userRoleEnum = pgEnum('user_role', ['admin', 'user']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: text('password_hash'),
  role: userRoleEnum('role').default('user').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const settings = pgTable('settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).unique().notNull(),
  welcomeMessage: text('welcome_message').default('您好！我是智能客服，很高兴为您服务。'),
  offlineMessage: text('offline_message').default('我们当前不在线，但您可以留言，我们会尽快回复您。'),
  autoOpenWidget: boolean('auto_open_widget').default(true),
  allowCustomerImageUpload: boolean('allow_customer_image_upload').default(true),
  allowAgentImageUpload: boolean('allow_agent_image_upload').default(true),
  brandLogoUrl: text('brand_logo_url').default(''),
  primaryColor: varchar('primary_color', { length: 7 }).default('#3F51B5'),
  backgroundColor: varchar('background_color', { length: 7 }).default('#F0F2F5'),
  workspaceName: varchar('workspace_name', { length: 255 }),
  workspaceDomain: varchar('workspace_domain', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const conversations = pgTable('conversations', {
    id: uuid('id').primaryKey().defaultRandom(),
    customerName: varchar('customer_name', { length: 255 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    isActive: boolean('is_active').default(true),
});

export const messages = pgTable('messages', {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id').references(() => conversations.id, { onDelete: 'cascade' }).notNull(),
    text: text('text'),
    sender: varchar('sender', { length: 50 }).notNull(), // 'agent' or 'customer'
    timestamp: timestamp('timestamp').defaultNow().notNull(),
    metadata: jsonb('metadata').$type<{ imageUrl?: string }>(),
});

export const quickReplies = pgTable('quick_replies', {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const systemSettings = pgTable('system_settings', {
  key: varchar('key', { length: 255 }).primaryKey(),
  value: jsonb('value'),
  description: text('description'),
  type: varchar('type', { length: 50 }).default('string').notNull(), // 'string', 'boolean', 'number'
  group: varchar('group', { length: 100 }).default('General').notNull(),
});


// Defines the relations between tables for Drizzle ORM
export const userRelations = relations(users, ({ one, many }) => ({
    settings: one(settings, {
        fields: [users.id],
        references: [settings.userId],
    }),
    quickReplies: many(quickReplies),
}));

export const settingsRelations = relations(settings, ({ one }) => ({
    user: one(users, {
        fields: [settings.userId],
        references: [users.id],
    }),
}));

export const conversationRelations = relations(conversations, ({ many }) => ({
    messages: many(messages),
}));

export const messageRelations = relations(messages, ({ one }) => ({
    conversation: one(conversations, {
        fields: [messages.conversationId],
        references: [conversations.id],
    }),
}));

export const quickReplyRelations = relations(quickReplies, ({ one }) => ({
    user: one(users, {
        fields: [quickReplies.userId],
        references: [users.id],
    }),
}));
