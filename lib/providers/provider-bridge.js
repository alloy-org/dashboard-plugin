// The embed sends model inputs and reads progress, never authorization headers or request destinations.
const PARTIAL_TEXT_INTERVAL = 250;
let nextRequest = 0;

// ----------------------------------------------------------------------------------------------
// @desc The embed bridge has a single reply per call. Poll only while a streaming request is pending,
//   and avoid overlapping polls when the host is busy.
// @param {object} app - Dashboard bridge.
// @param {Function} onPartialText - Receives the accumulated response.
// @param {string} requestId - Unique to one active stream.
// @returns {Function} Stops the pending timer and ignores any outstanding poll.
function observePartialText(app, onPartialText, requestId) {
  let active = true;
  let previous = "";
  let timer;
  const poll = async () => {
    try {
      const text = await app.providerProgress(requestId);
      if (active && typeof text === "string" && text && text !== previous) {
        previous = text;
        onPartialText(text);
      }
    } catch {
      // An unavailable preview must not interrupt the final result.
    }
    if (active) timer = setTimeout(poll, PARTIAL_TEXT_INTERVAL);
  };
  timer = setTimeout(poll, PARTIAL_TEXT_INTERVAL);
  return () => {
    active = false;
    clearTimeout(timer);
  };
}

// ----------------------------------------------------------------------------------------------
// @desc Unwrap a provider reply separately from the model-generated content, which can itself have an error field.
// @param {object} app - Dashboard bridge.
// @param {string} provider - Direct model, Amplenote or a scoring provider.
// @param {object} request - Serializable inputs.
// @param {Function} [onPartialText] - Optional streaming preview.
// @returns {Promise<*>} Model output.
export async function requestHostProvider(app, provider, request, onPartialText) {
  const requestId = typeof onPartialText === "function" ? `${ Date.now() }-${ ++nextRequest }-${ Math.random() }` : null;
  const stop = requestId ? observePartialText(app, onPartialText, requestId) : null;
  try {
    const reply = await app.requestProvider(provider, request, requestId);
    if (!reply || reply.embedCallFailed || reply.error) throw new Error(reply?.error || "Provider request failed");
    return reply.result;
  } finally {
    stop?.();
  }
}
