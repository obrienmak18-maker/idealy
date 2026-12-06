import type { Conversation, Message } from "../types";

export function hasConversationActivity(
  conversation: Conversation,
  messages: Message[]
): boolean {
  return messages.some((message) => message.conversationId === conversation.id);
}
