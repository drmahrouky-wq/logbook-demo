export class ApiError extends Error {
  public status: number;
  public issues?: Array<{ path: string; message: string }>;

  constructor(
    message: string,
    status: number,
    issues?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!(init.body instanceof FormData) && !headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include'
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errBody = await res.json();
      throw new ApiError(
        errBody.error || `Request failed with status ${res.status}`,
        res.status,
        errBody.issues
      );
    }
    throw new ApiError(`Request failed with status ${res.status}`, res.status);
  }

  return res.json() as Promise<T>;
}
