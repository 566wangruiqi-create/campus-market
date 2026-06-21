(function () {
  const metaBase = document.querySelector('meta[name="api-base"]')?.content?.trim();
  const configuredBase = window.CAMPUS_MARKET_API_BASE || metaBase;
  const isLocal = window.location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const baseUrl = (configuredBase || (isLocal ? "http://localhost:3000/api" : "/api")).replace(/\/$/, "");
  const tokenKey = "campus_market_token";

  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.data = data;
    }
  }

  function getToken() {
    return localStorage.getItem(tokenKey);
  }

  function setToken(token) {
    if (token) localStorage.setItem(tokenKey, token);
    else localStorage.removeItem(tokenKey);
  }

  async function request(path, options = {}) {
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined && !(options.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }

    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers,
        body: options.body === undefined || options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body)
      });
    } catch (error) {
      throw new ApiError("无法连接后端服务，请确认 API 已启动。", 0, { cause: error.message });
    }

    const type = response.headers.get("content-type") || "";
    const data = type.includes("application/json") ? await response.json() : null;
    if (!response.ok) {
      if (response.status === 401) setToken("");
      throw new ApiError(data?.message || `请求失败（${response.status}）`, response.status, data);
    }
    return data;
  }

  window.api = {
    baseUrl,
    ApiError,
    getToken,
    setToken,
    login: (credentials) => request("/auth/login", { method: "POST", body: credentials }),
    me: () => request("/auth/me"),
    listItems: (params = {}) => request(`/items?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== "" && value != null))}`),
    getItem: (id) => request(`/items/${id}`),
    createItem: (payload) => request("/items", { method: "POST", body: payload }),
    withdrawItem: (id) => request(`/items/${id}`, { method: "DELETE" }),
    updateItemStatus: (id, status, reviewNote = "") => request(`/items/${id}/status`, { method: "PATCH", body: { status, reviewNote } }),
    listOrders: (scope = "all") => request(`/orders?scope=${encodeURIComponent(scope)}`),
    createOrder: (payload) => request("/orders", { method: "POST", body: payload }),
    payOrder: (id) => request(`/orders/${id}/pay`, { method: "POST" }),
    updateOrderStatus: (id, status) => request(`/orders/${id}/status`, { method: "PATCH", body: { status } }),
    createDispute: (payload) => request("/disputes", { method: "POST", body: payload }),
    listDisputes: () => request("/disputes"),
    resolveDispute: (id, payload) => request(`/disputes/${id}/resolve`, { method: "PATCH", body: payload }),
    listUsers: () => request("/users"),
    getUser: (id) => request(`/users/${id}`),
    updateUserStatus: (id, status) => request(`/users/${id}/status`, { method: "PATCH", body: { status } }),
    adminStats: () => request("/users/admin/stats")
  };
})();
