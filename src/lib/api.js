export async function apiRequest(url, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Could not reach the API. Check that the server is running and try again.');
  }

  let body = null;
  if (response.status !== 204) {
    let responseText;
    try {
      responseText = await response.text();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new Error('Could not read the API response. Check your connection and try again.');
    }
    if (responseText) {
      try {
        body = JSON.parse(responseText);
      } catch {
        if (response.ok) {
          throw new Error('The server returned an invalid response. Please try again.');
        }
      }
    }
  }

  if (!response.ok) {
    const error = new Error(
      body?.error || `The request failed (${response.status}). Please try again.`,
    );
    error.status = response.status;
    throw error;
  }

  if (response.status !== 204 && body === null) {
    throw new Error('The server returned an empty response. Please try again.');
  }

  return body;
}
