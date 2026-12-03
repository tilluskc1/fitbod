// (S10) The two calls the sender uses from web-push 4 (it ships no types of its own).
declare module 'web-push' {
  type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
  type Options = { vapidDetails?: { subject: string; publicKey: string; privateKey: string }; TTL?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high'; topic?: string; timeout?: number };
  export class WebPushError extends Error {
    statusCode: number;
  }
  export function sendNotification(subscription: Subscription, payload?: string, options?: Options): Promise<{ statusCode: number }>;
  const webPush: { sendNotification: typeof sendNotification; WebPushError: typeof WebPushError };
  export default webPush;
}
