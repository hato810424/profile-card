export interface GraphQLError {
	message: string;
	type?: string;
	path?: string[];
}

export interface GraphQLResponse<T> {
	data?: T;
	errors?: GraphQLError[];
}

const DEFAULT_FETCH_TIMEOUT_MS = 8000;

async function fetchWithTimeout(
	input: RequestInfo,
	init: RequestInit,
	timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<Response> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(input, { ...init, signal: controller.signal });
	} finally {
		clearTimeout(timer);
	}
}

export async function githubGraphql<T>(
	token: string,
	query: string,
	variables: Record<string, unknown>,
	timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<GraphQLResponse<T>> {
	const res = await fetchWithTimeout(
		'https://api.github.com/graphql',
		{
		method: 'POST',
		headers: {
			Authorization: `bearer ${token}`,
			'Content-Type': 'application/json',
			'User-Agent': 'profile-card-worker',
		},
		body: JSON.stringify({ query, variables }),
		},
		timeoutMs,
	);

	if (!res.ok) {
		const body = await res.text();
		throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 200)}`);
	}

	return (await res.json()) as GraphQLResponse<T>;
}

export async function githubRest<T>(
	token: string,
	path: string,
	timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
): Promise<T> {
	const res = await fetchWithTimeout(`https://api.github.com${path}`, {
		headers: {
			Authorization: `bearer ${token}`,
			Accept: 'application/vnd.github+json',
			'User-Agent': 'profile-card-worker',
		},
	},
	timeoutMs);

	if (!res.ok) {
		const body = await res.text();
		throw new Error(`GitHub REST ${res.status} ${path}: ${body.slice(0, 200)}`);
	}

	return (await res.json()) as T;
}