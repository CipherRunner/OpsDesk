import {
  HttpBackend,
  HttpErrorResponse,
  HttpResponse,
  type HttpEvent,
  type HttpRequest,
} from '@angular/common/http';
import { Observable } from 'rxjs';

export type Reply = { status: number; body?: unknown };
type Handler = (request: HttpRequest<unknown>) => Reply | Promise<Reply>;

export const ok = (body: unknown = {}): Reply => ({ status: 200, body });

/**
 * Stands in for the network, below the interceptor, so tests exercise the real client code.
 * Routes are written as `GET /tickets`; status 0 means that the server could not be reached.
 */
export class FakeApi implements HttpBackend {
  readonly requests: HttpRequest<unknown>[] = [];
  private readonly routes = new Map<string, Handler>();
  private fallback: Handler = (request) => {
    throw new Error(`Unexpected request: ${request.method} ${request.url}`);
  };

  on(route: string, reply: Reply | Handler): this {
    this.routes.set(route, typeof reply === 'function' ? reply : () => reply);
    return this;
  }

  onAny(handler: Handler): this {
    this.fallback = handler;
    return this;
  }

  /** Requests to one route, oldest first. */
  sent(route: string): HttpRequest<unknown>[] {
    return this.requests.filter((request) => routeOf(request) === route);
  }

  /** Every request that reached the fake server, as `METHOD url authorization`. */
  get log(): string[] {
    return this.requests.map(
      (request) => `${routeOf(request)} ${request.headers.get('Authorization') ?? '-'}`,
    );
  }

  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    return new Observable((subscriber) => {
      this.requests.push(request);
      const handler = this.routes.get(routeOf(request)) ?? this.fallback;

      Promise.resolve()
        .then(() => handler(request))
        .then(({ status, body = null }) => {
          if (status >= 200 && status < 300) {
            subscriber.next(new HttpResponse({ status, body, url: request.url }));
            subscriber.complete();
          } else {
            subscriber.error(new HttpErrorResponse({ status, error: body, url: request.url }));
          }
        })
        .catch((error: unknown) => subscriber.error(error));
    });
  }
}

function routeOf(request: HttpRequest<unknown>): string {
  return `${request.method} ${request.url.replace(/^\/api/, '')}`;
}
