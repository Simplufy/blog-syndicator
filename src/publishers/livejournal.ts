import xmlrpc from 'xmlrpc';
import crypto from 'crypto';
import { BasePublisher, PublishInput, PublishResult } from './base-publisher';
import { PlatformConfig } from '../config/platforms';

type LiveJournalConfig = PlatformConfig & {
  username: string;
  password: string;
};

/**
 * LiveJournal publisher - uses XML-RPC API.
 *
 * Setup:
 * 1. Create a LiveJournal account at livejournal.com
 * 2. Set LIVEJOURNAL_USERNAME and LIVEJOURNAL_PASSWORD in .env
 */
export class LiveJournalPublisher extends BasePublisher {
  readonly platformName = 'livejournal';

  constructor(config: LiveJournalConfig) {
    super(config);
  }

  private get ljConfig(): LiveJournalConfig {
    return this.config as LiveJournalConfig;
  }

  async validate(): Promise<boolean> {
    return !!(this.ljConfig.username && this.ljConfig.password);
  }

  async publish(input: PublishInput): Promise<PublishResult> {
    try {
      const client = xmlrpc.createSecureClient({
        host: 'www.livejournal.com',
        port: 443,
        path: '/interface/xmlrpc',
      });

      const now = new Date();
      const challenge = await this.getChallenge(client);
      const authResponse = this.hashChallenge(challenge, this.ljConfig.password);

      const params = {
        username: this.ljConfig.username,
        auth_method: 'challenge',
        auth_challenge: challenge,
        auth_response: authResponse,
        ver: 1,
        subject: input.title,
        event: input.articleHtml,
        lineendings: 'unix',
        year: now.getFullYear(),
        mon: now.getMonth() + 1,
        day: now.getDate(),
        hour: now.getHours(),
        min: now.getMinutes(),
        props: {
          opt_preformatted: true, // Content is already HTML
          taglist: input.keyword,
        },
      };

      const result = await this.callRpc(client, 'LJ.XMLRPC.postevent', params);
      const postUrl = `https://${this.ljConfig.username}.livejournal.com/${result.itemid}.html`;

      return this.success(postUrl);
    } catch (err) {
      return this.failure(`LiveJournal publish failed: ${(err as Error).message}`);
    }
  }

  private getChallenge(client: xmlrpc.Client): Promise<string> {
    return new Promise((resolve, reject) => {
      client.methodCall('LJ.XMLRPC.getchallenge', [], (err: any, result: any) => {
        if (err) reject(err);
        else resolve(result.challenge);
      });
    });
  }

  private hashChallenge(challenge: string, password: string): string {
    const passHash = crypto.createHash('md5').update(password).digest('hex');
    return crypto.createHash('md5').update(challenge + passHash).digest('hex');
  }

  private callRpc(client: xmlrpc.Client, method: string, params: Record<string, unknown>): Promise<{ itemid: string }> {
    return new Promise((resolve, reject) => {
      client.methodCall(method, [params], (err: any, result: any) => {
        if (err) reject(err);
        else resolve(result);
      });
    });
  }
}
