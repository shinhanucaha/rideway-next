type RideRequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT';
  body?: object;
  signal?: AbortSignal;
};

export class RideRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'RideRequestError';
  }
}

export async function rideRequest<Result>(path: string, { method = 'GET', body, signal }: RideRequestOptions = {}): Promise<Result> {
  const response = await fetch(path, {
    method,
    cache: 'no-store',
    signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new RideRequestError(data.message || 'The request failed.', response.status);
  return data;
}
