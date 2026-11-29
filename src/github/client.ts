export interface GraphQLError {
	message: string;
	type?: string;
	path?: string[];
}

export interface GraphQLResponse<T> {
	data?: T;
	errors?: GraphQLError[];
}

export async function githubGraphql<T>(
	token: string,
	query: string,
	variables: Record<string, unknown>,
): Promise<GraphQLResponse<T>> {
	const res = await fetch('https://api.github.com/graphql', {
		method: 'POST',
		headers: {
			Authorization: `bearer ${token}`,
			'Content-Type': 'application/json',
			'User-Agent': 'profile-card-worker',
		},
		body: JSON.stringify({ query, variables }),
	});

	if (!res.ok) {
		const body = await res.text();
		throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body.slice(0, 200)}`);
	}

	return (await res.json()) as GraphQLResponse<T>;
}

export async function githubRest<T>(
	token: string,
	path: string,
): Promise<T> {
	const res = await fetch(`https://api.github.com${path}`, {
		headers: {
			Authorization: `bearer ${token}`,
			Accept: 'application/vnd.github+json',
			'User-Agent': 'profile-card-worker',
		},
	});

	if (!res.ok) {
		const body = await res.text();
		throw new Error(`GitHub REST ${res.status} ${path}: ${body.slice(0, 200)}`);
	}

	return (await res.json()) as T;
}