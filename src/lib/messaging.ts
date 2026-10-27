export function canMessageApplication(status: string): boolean {
  return status === "accepted";
}

export function countUnreadMessages(
  messages: Array<{ sender_id: string; read_at: string | null }>,
  userId: string,
): number {
  return messages.filter((message) => message.sender_id !== userId && message.read_at === null)
    .length;
}
