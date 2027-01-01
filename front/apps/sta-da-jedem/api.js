const OFFLINE = "Server nije dostupan. Proveri vezu pa probaj ponovo.";

async function call(method, path, { body, adminKey, memberKey } = {}) {
  let res, data;
  try {
    res = await fetch(`/api/sta-da-jedem/groups${path}`, {
      method,
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(adminKey && { "x-admin-key": adminKey }),
        ...(memberKey && { "x-member-key": memberKey }),
      },
      body: body && JSON.stringify(body),
    });
    data = await res.json();
  } catch {
    throw new Error(OFFLINE);
  }
  if (!res.ok) throw Object.assign(new Error(data.error || OFFLINE), { status: res.status });
  return data;
}

export const api = {
  create: (body) => call("POST", "", { body }),
  get: (code, memberKey) => call("GET", `/${code}`, { memberKey }),
  vote: (code, body) => call("PUT", `/${code}/vote`, { body }),
  spin: (code, wheel, adminKey) => call("POST", `/${code}/spin?wheel=${wheel}`, { adminKey }),
  reopen: (code, wheel, adminKey) => call("POST", `/${code}/reopen?wheel=${wheel}`, { adminKey }),
  veto: (code, wheel, body) => call("PUT", `/${code}/veto?wheel=${wheel}`, { body }),
  round: (code, body, adminKey) => call("POST", `/${code}/round`, { body, adminKey }),
  remove: (code, id, adminKey) => call("DELETE", `/${code}/members/${id}`, { adminKey }),
  startGame: (code, body, adminKey) => call("POST", `/${code}/game`, { body, adminKey }),
  endGame: (code, adminKey) => call("DELETE", `/${code}/game`, { adminKey }),
  joinGame: (code, body) => call("POST", `/${code}/game/join`, { body }),
  gameSpin: (code, adminKey) => call("POST", `/${code}/game/spin`, { adminKey }),
  ballot: (code, body) => call("PUT", `/${code}/game/ballot`, { body }),
  closeBallot: (code, adminKey) => call("POST", `/${code}/game/close`, { adminKey }),
};
