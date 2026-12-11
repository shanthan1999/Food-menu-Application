let notify = () => {};

export function onConnectionChange(fn) {
  notify = fn;
}

export async function apiFetch(url, options) {
  try {
    const res = await fetch(url, options);
    notify(true);
    return res;
  } catch (err) {
    notify(false);
    throw err;
  }
}

export async function safeJson(url, options) {
  try {
    const res = await apiFetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: (data && data.error) || (res.ok ? "" : "Something went wrong. Please try again."),
    };
  } catch {
    return { ok: false, status: 0, data: null, error: "Cannot reach the server. Please check it is running and try again." };
  }
}
