const state = {
  currentUser: null,
  guestMode: false,
  selectedRole: "student",
  currentStatusFilter: "published",
  currentCategoryFilter: "全部",
  currentOrderTab: "published",
  currentItem: null,
  currentOrders: [],
  currentPublishedItems: [],
  pendingOrder: null,
  detailReturnPage: "page-list",
  listTimer: null
};

const categories = ["全部", "书籍", "电子产品", "生活用品", "服饰", "运动", "其他"];

const itemStatusText = {
  pending: "待审核",
  published: "已发布",
  trading: "交易中",
  sold: "已售出",
  withdrawn: "已下架",
  rejected: "审核拒绝"
};

const orderStatusText = {
  pending_payment: "待支付",
  waiting_place: "待放置",
  placed: "已放置 / 待取件",
  completed: "订单完成",
  disputed: "争议处理中",
  cancelled: "订单已取消"
};

const publishedItemStatusHints = {
  pending: "等待管理员审核",
  published: "已上架，等待买家购买",
  trading: "已有买家购买，请在“我卖出的”中处理订单",
  sold: "交易已完成",
  rejected: "审核未通过",
  withdrawn: "商品已下架"
};

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function money(value) {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function dateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? escapeHtml(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function isAdmin() {
  return state.currentUser?.role === "admin";
}

function isStudent() {
  return state.currentUser?.role === "student";
}

function isGuest() {
  return !state.currentUser;
}

function icon(category) {
  return {
    书籍: "fa-book",
    电子产品: "fa-laptop",
    生活用品: "fa-couch",
    服饰: "fa-tshirt",
    运动: "fa-running",
    其他: "fa-box"
  }[category] || "fa-box";
}

function loadingHtml(text = "正在加载") {
  return `<div class="loading"><i class="fas fa-spinner fa-spin"></i>${escapeHtml(text)}...</div>`;
}

function emptyHtml(text, iconName = "fa-box-open") {
  return `<div class="list-empty"><i class="fas ${iconName}"></i><p>${escapeHtml(text)}</p></div>`;
}

function itemBadge(status) {
  const css = {
    pending: "badge-warning",
    published: "badge-success",
    trading: "badge-info",
    sold: "badge-danger",
    withdrawn: "badge-muted",
    rejected: "badge-muted"
  }[status] || "badge-muted";
  return `<span class="badge ${css}">${escapeHtml(itemStatusText[status] || status)}</span>`;
}

function orderBadge(status) {
  const css = {
    pending_payment: "badge-warning",
    waiting_place: "badge-warning",
    placed: "badge-info",
    completed: "badge-success",
    disputed: "badge-danger",
    cancelled: "badge-muted"
  }[status] || "badge-muted";
  return `<span class="badge ${css}">${escapeHtml(orderStatusText[status] || status)}</span>`;
}

function showToast(message, type = "info") {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = `toast show ${type === "error" ? "error" : ""}`;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.className = "toast";
  }, 2600);
}

function friendlyError(error) {
  if (error?.status === 401) {
    state.currentUser = null;
    api.setToken("");
    updateVisibility();
    return "登录状态已失效，请重新登录。";
  }
  return error?.message || "操作失败，请稍后重试。";
}

async function withButton(button, task) {
  const original = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 请稍候';
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

function selectRole(role) {
  state.selectedRole = role;
  document.querySelectorAll(".role-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.role === role);
  });
  $("loginId").value = role === "admin" ? "admin" : "2024001";
}

async function handleLogin() {
  const account = $("loginId").value.trim();
  const password = $("loginPassword").value;
  if (!account || !password) {
    showToast("请输入账号和密码。", "error");
    return;
  }

  const button = $("loginButton");
  try {
    const data = await withButton(button, () => api.login({ account, password, role: state.selectedRole }));
    api.setToken(data.token);
    state.currentUser = data.user;
    state.guestMode = false;
    state.currentStatusFilter = isAdmin() ? "" : "published";
    state.currentCategoryFilter = "全部";
    updateVisibility();
    await navigateTo("page-home");
  } catch (error) {
    showResult("error", "登录失败", friendlyError(error), "page-login");
  }
}

async function browseOnly() {
  api.setToken("");
  state.currentUser = null;
  state.guestMode = true;
  state.currentStatusFilter = "published";
  state.currentCategoryFilter = "全部";
  updateVisibility();
  await navigateTo("page-home");
}

function logout() {
  api.setToken("");
  state.currentUser = null;
  state.guestMode = false;
  state.currentItem = null;
  state.pendingOrder = null;
  updateVisibility();
  navigateTo("page-login");
}

function updateVisibility() {
  const admin = isAdmin();
  const guest = isGuest();
  $("headerPublishBtn")?.classList.toggle("hidden", admin || guest);
  $("headerOrdersBtn")?.classList.toggle("hidden", admin || guest);
  $("headerLoginBtn")?.classList.toggle("hidden", !guest);
  $("headerLogoutBtn")?.classList.toggle("hidden", guest);
  $("listPublishBtn")?.classList.toggle("hidden", admin || guest);
}

async function navigateTo(pageId) {
  if (pageId === "page-publish" && !isStudent()) return openPublishPage();
  if (pageId === "page-orders" && !isStudent()) return openOrdersPage();
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  $(pageId)?.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });

  try {
    if (pageId === "page-home") await renderHome();
    if (pageId === "page-list") await renderList();
    if (pageId === "page-orders") await renderOrders(state.currentOrderTab);
    if (pageId === "page-audit") await renderAudit();
    if (pageId === "page-disputes-admin") await renderAdminDisputes();
    if (pageId === "page-users") await renderUsers();
  } catch (error) {
    if (pageId === "page-home") {
      $("homeItems").innerHTML = emptyHtml(friendlyError(error), "fa-triangle-exclamation");
    }
    showToast(friendlyError(error), "error");
  }
}

function openPublishPage() {
  if (isGuest()) {
    showResult("error", "请先登录", "游客只能浏览商品，发布闲置需要登录学生账号。");
    return;
  }
  if (isAdmin()) {
    showResult("error", "管理员不可发布", "管理员账号只负责用户、商品、审核和争议管理。");
    return;
  }
  $("pContact").value = state.currentUser?.phone || "";
  navigateTo("page-publish");
}

function openOrdersPage() {
  if (!isStudent()) {
    showResult("error", "请先登录", "查看订单需要登录学生账号。");
    return;
  }
  state.currentOrderTab = "published";
  navigateTo("page-orders");
}

async function renderHome() {
  updateVisibility();
  renderCategories();
  const userName = state.currentUser?.name || "游客";
  $("welcomeMsg").textContent = `你好，${userName}！`;
  $("welcomeSub").textContent = isAdmin() ? "欢迎进入校园集市管理后台。" : "让闲置物品在校园里继续发挥价值。";

  const stats = $("adminStats");
  const categoryCard = $("homeCategoryCard");
  const latestHeader = $("homeLatestHeader");
  const container = $("homeItems");

  if (isAdmin()) {
    stats.classList.remove("hidden");
    categoryCard.classList.add("hidden");
    latestHeader.classList.add("hidden");
    container.innerHTML = loadingHtml("加载管理数据");
    const data = await api.adminStats();
    stats.innerHTML = `
      <div class="stat"><div class="text-xs text-light">待审核商品</div><b>${Number(data.pendingItems || 0)}</b></div>
      <div class="stat"><div class="text-xs text-light">进行中订单</div><b>${Number(data.activeOrders || 0)}</b></div>
      <div class="stat"><div class="text-xs text-light">待处理争议</div><b>${Number(data.pendingDisputes || 0)}</b></div>
      <div class="stat"><div class="text-xs text-light">用户总数</div><b>${Number(data.users || 0)}</b></div>`;
    container.innerHTML = `
      <div class="card">
        <div class="fw">管理员后台</div>
        <p class="text-sm text-light mt-8">审核发布内容、维护用户和订单争议。</p>
        <div class="order-footer">
          <button class="btn btn-sm" type="button" onclick="goAdminGoods()">商品管理</button>
          <button class="btn btn-sm btn-secondary" type="button" onclick="navigateTo('page-users')">用户管理</button>
          <button class="btn btn-sm btn-outline" type="button" onclick="navigateTo('page-audit')">商品审核</button>
          <button class="btn btn-sm btn-outline" type="button" onclick="navigateTo('page-disputes-admin')">争议处理</button>
        </div>
      </div>`;
    return;
  }

  stats.classList.add("hidden");
  categoryCard.classList.remove("hidden");
  latestHeader.classList.remove("hidden");
  container.innerHTML = loadingHtml("加载最新商品");
  const data = await api.listItems({ status: "published", limit: 6 });
  container.innerHTML = data.items?.length ? data.items.map(itemCard).join("") : emptyHtml("暂无可购买商品");
}

function renderCategories() {
  $("categoryGrid").innerHTML = categories.map((category) => `
    <button class="cat" type="button" onclick="goList('published','${category}')">
      <i class="fas ${category === "全部" ? "fa-th-large" : icon(category)}"></i>
      <span>${category}</span>
    </button>`).join("");
  $("pCategory").innerHTML = '<option value="">请选择</option>' + categories
    .filter((category) => category !== "全部")
    .map((category) => `<option value="${category}">${category}</option>`)
    .join("");
}

function goList(status = "published", category = "全部") {
  state.currentStatusFilter = status;
  state.currentCategoryFilter = category;
  navigateTo("page-list");
}

function goMyItems() {
  state.currentStatusFilter = "mine";
  state.currentCategoryFilter = "全部";
  return navigateTo("page-list");
}

function goAdminGoods() {
  state.currentStatusFilter = "";
  state.currentCategoryFilter = "全部";
  navigateTo("page-list");
}

function setStatusFilter(status) {
  state.currentStatusFilter = status;
  renderList();
}

function setCategoryFilter(category) {
  state.currentCategoryFilter = category;
  renderList();
}

function renderTabs() {
  const statuses = isAdmin()
    ? [["", "全部"], ["pending", "待审核"], ["published", "已发布"], ["trading", "交易中"], ["sold", "已售出"], ["withdrawn", "已下架"], ["rejected", "审核拒绝"]]
    : isGuest()
      ? [["published", "已发布"], ["sold", "已售出"]]
      : [["published", "已发布"], ["trading", "交易中"], ["sold", "已售出"], ["mine", "我的"]];

  $("statusTabs").innerHTML = statuses.map(([value, label]) => `
    <button class="filter-tab ${state.currentStatusFilter === value ? "active" : ""}" type="button" onclick="setStatusFilter('${value}')">${label}</button>`).join("");
  $("categoryTabs").innerHTML = categories.map((category) => `
    <button class="filter-tab ${state.currentCategoryFilter === category ? "active" : ""}" type="button" onclick="setCategoryFilter('${category}')">${category}</button>`).join("");
}

function scheduleListRender() {
  clearTimeout(state.listTimer);
  state.listTimer = setTimeout(renderList, 260);
}

async function renderList() {
  updateVisibility();
  $("listPageTitle").innerHTML = `<i class="fas fa-list-ul"></i> ${isAdmin() ? "商品管理" : "物品列表"}`;
  renderTabs();
  const container = $("listContainer");
  container.innerHTML = loadingHtml("加载商品");
  const params = {
    status: state.currentStatusFilter === "mine" ? "" : state.currentStatusFilter,
    scope: state.currentStatusFilter === "mine" ? "mine" : "",
    category: state.currentCategoryFilter === "全部" ? "" : state.currentCategoryFilter,
    search: $("searchInput").value.trim()
  };
  try {
    const data = await api.listItems(params);
    container.innerHTML = data.items?.length ? data.items.map(itemCard).join("") : emptyHtml("没有找到匹配的物品", "fa-inbox");
  } catch (error) {
    container.innerHTML = emptyHtml(friendlyError(error), "fa-triangle-exclamation");
  }
}

function itemCard(item) {
  return `
    <article class="item-card" onclick="viewDetail(${Number(item.id)})">
      <div class="item-img"><i class="fas ${icon(item.category)}"></i></div>
      <div class="order-info">
        <div class="title">${escapeHtml(item.title)}</div>
        <div class="desc">${escapeHtml(item.description || "暂无描述")}</div>
        <div class="meta">
          <span>${escapeHtml(item.category)}</span>
          <span>${escapeHtml(item.conditionLabel || "未填写")}</span>
          <span><i class="fas fa-map-marker-alt"></i> ${escapeHtml(item.pickupLocation || "未填写")}</span>
          ${itemBadge(item.status)}
        </div>
        <div class="price">${money(item.price)}</div>
      </div>
    </article>`;
}

function activePageId() {
  return document.querySelector(".page.active")?.id || "page-list";
}

function detailGoBack() {
  navigateTo(state.detailReturnPage || "page-list");
}

async function viewDetail(id, returnPage) {
  const from = returnPage || activePageId();
  state.detailReturnPage = from === "page-detail" ? "page-list" : from;
  $("detailContainer").innerHTML = loadingHtml("加载商品详情");
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  $("page-detail").classList.add("active");
  try {
    const data = await api.getItem(id);
    state.currentItem = data.item;
    renderItemDetail(data.item);
  } catch (error) {
    $("detailContainer").innerHTML = emptyHtml(friendlyError(error), "fa-triangle-exclamation");
  }
}

function renderItemDetail(item) {
  const owner = isStudent() && Number(item.publisherId) === Number(state.currentUser.id);
  const canBuy = isStudent() && !owner && item.status === "published";
  const guestCanView = isGuest() && item.status === "published";
  let actions = "";

  if (canBuy) actions += `<button class="btn btn-warning" type="button" onclick="goCheckout(${Number(item.id)})"><i class="fas fa-shopping-cart"></i> 立即购买</button>`;
  if (guestCanView) actions += `<button class="btn btn-warning" type="button" onclick="showResult('error','请先登录','游客只能浏览商品，购买商品需要登录学生账号。')"><i class="fas fa-sign-in-alt"></i> 登录后购买</button>`;
  if (owner && item.status === "pending") actions += `<button class="btn btn-outline" type="button" onclick="withdrawItem(${Number(item.id)})"><i class="fas fa-trash"></i> 撤销</button>`;
  actions += adminItemActions(item);
  actions += `<button class="btn btn-outline" type="button" onclick="detailGoBack()">返回</button>`;

  $("detailContainer").innerHTML = `
    <div class="card">
      <div class="detail-img"><i class="fas ${icon(item.category)}"></i></div>
      <div class="detail-title">${escapeHtml(item.title)}</div>
      <div class="detail-price">${money(item.price)}</div>
      <div class="meta">
        <span>${escapeHtml(item.category)}</span>
        <span>${escapeHtml(item.conditionLabel || "未填写")}</span>
        <span>卖家：${escapeHtml(item.publisherName)}</span>
        <span>浏览 ${Number(item.views || 0)}</span>
        ${itemBadge(item.status)}
      </div>
      <div class="divider"></div>
      <div class="text-sm line-height">${escapeHtml(item.description || "暂无详细描述")}</div>
      <div class="mt-8 text-sm"><i class="fas fa-map-marker-alt"></i> 取件位置：${escapeHtml(item.pickupLocation || "未填写")}</div>
      <div class="mt-8 text-sm text-light"><i class="fas fa-lock"></i> 联系方式：${item.contact ? escapeHtml(item.contact) : "支付并生成订单后可见"}</div>
      ${item.reviewNote ? `<div class="mt-8 text-sm text-light">审核说明：${escapeHtml(item.reviewNote)}</div>` : ""}
      <div class="detail-actions">${actions}</div>
    </div>`;
}

function adminItemActions(item) {
  if (!isAdmin()) return "";
  if (item.status === "pending") {
    return `<button class="btn" type="button" onclick="auditItem(${Number(item.id)},true)">通过</button>
      <button class="btn btn-danger" type="button" onclick="auditItem(${Number(item.id)},false)">拒绝</button>`;
  }
  if (["published", "trading"].includes(item.status)) {
    return `<button class="btn btn-danger" type="button" onclick="adminSetItemStatus(${Number(item.id)},'withdrawn')">下架商品</button>`;
  }
  if (["withdrawn", "rejected"].includes(item.status)) {
    return `<button class="btn btn-secondary" type="button" onclick="adminSetItemStatus(${Number(item.id)},'published')">恢复发布</button>`;
  }
  return "";
}

async function handlePublish(event) {
  event.preventDefault();
  if (!isStudent()) return openPublishPage();
  const button = event.submitter;
  const payload = {
    title: $("pTitle").value.trim(),
    category: $("pCategory").value,
    price: Number($("pPrice").value),
    conditionLabel: $("pCondition").value,
    pickupLocation: $("pPickupLocation").value.trim(),
    description: $("pDesc").value.trim(),
    contact: $("pContact").value.trim()
  };
  try {
    await withButton(button, () => api.createItem(payload));
    event.target.reset();
    state.currentOrderTab = "published";
    showResult("success", "提交成功", "商品已提交管理员审核，可在“我的交易 - 我发布的”中随时查看审核状态。", "page-orders");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function withdrawItem(id) {
  try {
    await api.withdrawItem(id);
    showToast("商品已撤销。");
    state.currentOrderTab = "published";
    await navigateTo("page-orders");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function adminSetItemStatus(id, status) {
  try {
    await api.updateItemStatus(id, status);
    showToast(`商品状态已更新为“${itemStatusText[status]}”。`);
    if (activePageId() === "page-detail") {
      const data = await api.getItem(id);
      state.currentItem = data.item;
      renderItemDetail(data.item);
    } else {
      await renderList();
    }
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function auditItem(id, pass) {
  const reviewNote = pass ? "审核通过" : "商品信息不符合发布规范，请修改后重新发布";
  try {
    await api.updateItemStatus(id, pass ? "published" : "rejected", reviewNote);
    showToast(pass ? "审核已通过。" : "审核已拒绝。");
    if (activePageId() === "page-audit") await renderAudit();
    else await navigateTo("page-audit");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function renderAudit() {
  if (!isAdmin()) return showResult("error", "无权限访问", "只有管理员可以进入商品审核页面。");
  const container = $("auditContainer");
  container.innerHTML = loadingHtml("加载待审核商品");
  const data = await api.listItems({ status: "pending" });
  container.innerHTML = data.items?.length ? data.items.map((item) => `
    <div class="audit-item">
      <div class="flex-between"><div class="fw">${escapeHtml(item.title)}</div>${itemBadge(item.status)}</div>
      <div class="text-sm text-light mt-8">${escapeHtml(item.category)} · ${escapeHtml(item.conditionLabel)} · ${escapeHtml(item.publisherName)} · ${escapeHtml(item.pickupLocation)}</div>
      <div class="text-sm mt-8 line-height">${escapeHtml(item.description || "无描述")}</div>
      <div class="price">${money(item.price)}</div>
      <div class="order-footer">
        <button class="btn btn-sm" type="button" onclick="auditItem(${Number(item.id)},true)">通过</button>
        <button class="btn btn-sm btn-danger" type="button" onclick="auditItem(${Number(item.id)},false)">拒绝</button>
        <button class="btn btn-sm btn-outline" type="button" onclick="viewDetail(${Number(item.id)},'page-audit')">详情</button>
      </div>
    </div>`).join("") : emptyHtml("暂无待审核商品", "fa-check-circle");
}

async function goCheckout(id) {
  if (!isStudent()) return showResult("error", "请先登录", "游客只能浏览商品，购买商品需要登录学生账号。");
  try {
    const data = await api.getItem(id);
    const item = data.item;
    if (item.status !== "published") throw new Error("该商品已不可购买。");
    state.currentItem = item;
    state.detailReturnPage = "page-detail";
    $("checkoutItemId").value = item.id;
    $("checkoutSummary").innerHTML = `
      <div class="flex-between">
        <div>
          <div class="fw">${escapeHtml(item.title)}</div>
          <div class="text-sm text-light mt-8 line-height">卖家：${escapeHtml(item.publisherName)}<br>取件位置：${escapeHtml(item.pickupLocation)}<br>联系方式：支付成功后可见</div>
        </div>
        <div class="price">${money(item.price)}</div>
      </div>`;
    $("checkoutPhone").value = state.currentUser.phone || "";
    $("checkoutNote").value = "";
    navigateTo("page-checkout");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function createOrder(event) {
  event.preventDefault();
  const button = event.submitter;
  const payload = {
    itemId: Number($("checkoutItemId").value),
    buyerContact: $("checkoutPhone").value.trim(),
    note: $("checkoutNote").value.trim()
  };
  try {
    const data = await withButton(button, () => api.createOrder(payload));
    state.pendingOrder = data.order;
    $("paymentBox").innerHTML = `
      <i class="fas fa-qrcode"></i>
      <h2>模拟支付</h2>
      <p class="text-sm text-light mt-8 line-height">课程设计采用模拟支付。确认后将锁定商品、生成有效订单，并把商品状态改为“交易中”。</p>
      <div class="price mt-12">${money(data.order.amount)}</div>
      <button class="btn btn-warning mt-16" type="button" onclick="confirmPayment()"><i class="fas fa-check-circle"></i> 确认支付</button>`;
    navigateTo("page-payment");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function confirmPayment() {
  if (!state.pendingOrder) return;
  const button = $("paymentBox").querySelector(".btn");
  try {
    const data = await withButton(button, () => api.payOrder(state.pendingOrder.id));
    state.pendingOrder = null;
    state.currentOrderTab = "buying";
    showResult(
      "success",
      "支付成功，订单已生成",
      `您已购买“${escapeHtml(data.order.itemTitle)}”。<br>取件位置：${escapeHtml(data.order.pickupLocation)}<br>卖家联系方式：${escapeHtml(data.order.sellerContact)}<br>订单状态：等待卖家放置。`,
      "page-orders"
    );
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

function switchOrderTab(tab) {
  state.currentOrderTab = tab;
  renderOrders(tab);
}

async function renderOrders(tab) {
  if (!isStudent()) return showResult("error", "请先登录", "查看订单需要登录学生账号。");
  state.currentOrderTab = tab || "published";
  document.querySelectorAll(".order-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === state.currentOrderTab);
  });
  const container = $("orderListContainer");
  container.innerHTML = loadingHtml(state.currentOrderTab === "published" ? "加载发布记录" : "加载订单");
  try {
    if (state.currentOrderTab === "published") {
      const data = await api.listItems({ scope: "mine" });
      state.currentPublishedItems = data.items || [];
      container.innerHTML = state.currentPublishedItems.length
        ? state.currentPublishedItems.map(publishedItemCard).join("")
        : emptyHtml("你还没有发布过商品", "fa-box-open");
      return;
    }

    const data = await api.listOrders(state.currentOrderTab);
    state.currentOrders = data.orders || [];
    container.innerHTML = state.currentOrders.length ? state.currentOrders.map(orderCard).join("") : emptyHtml("暂无相关订单");
  } catch (error) {
    container.innerHTML = emptyHtml(friendlyError(error), "fa-triangle-exclamation");
  }
}

function publishedItemCard(item) {
  const statusHint = publishedItemStatusHints[item.status] || "商品状态已更新";
  return `
    <article class="published-item-card status-${escapeHtml(item.status)}">
      <div class="flex-between">
        <span class="text-xs text-light">发布时间：${dateTime(item.createdAt)}</span>
        ${itemBadge(item.status)}
      </div>
      <div class="published-item-main mt-8">
        <div class="item-img"><i class="fas ${icon(item.category)}"></i></div>
        <div class="order-info">
          <div class="title">${escapeHtml(item.title)}</div>
          <div class="price">${money(item.price)}</div>
          <div class="meta">
            <span>${escapeHtml(item.category)}</span>
            <span>${escapeHtml(item.conditionLabel || "未填写")}</span>
            <span><i class="fas fa-map-marker-alt"></i> ${escapeHtml(item.pickupLocation || "未填写")}</span>
          </div>
        </div>
      </div>
      <div class="published-item-hint"><i class="fas fa-circle-info"></i>${escapeHtml(statusHint)}</div>
      <div class="order-footer">
        ${item.status === "trading" ? '<button class="btn btn-sm btn-secondary" type="button" onclick="switchOrderTab(\'selling\')">处理卖出订单</button>' : ""}
        <button class="btn btn-sm btn-outline" type="button" onclick="viewDetail(${Number(item.id)},'page-orders')">查看详情</button>
      </div>
    </article>`;
}

function orderFlowHtml(status) {
  const levels = { waiting_place: 1, placed: 2, completed: 3 };
  const level = levels[status] || 0;
  return `<div class="order-flow">${[["待放置", 1], ["待取件", 2], ["已完成", 3]].map(([label, no]) =>
    `<div class="flow-step ${level >= no ? "done" : ""}"><i>${no}</i>${label}</div>`).join("")}</div>`;
}

function orderCard(order) {
  const sellerView = Number(order.sellerId) === Number(state.currentUser.id);
  const buyerView = Number(order.buyerId) === Number(state.currentUser.id);
  let actions = "";
  if (buyerView && order.status === "pending_payment") actions += `<button class="btn btn-sm btn-warning" type="button" onclick="payExistingOrder(${Number(order.id)})">继续支付</button>`;
  if (sellerView && order.status === "waiting_place") actions += `<button class="btn btn-sm btn-secondary" type="button" onclick="changeOrderStatus(${Number(order.id)},'placed')">我已放置物品</button>`;
  if (buyerView && order.status === "placed") actions += `<button class="btn btn-sm" type="button" onclick="changeOrderStatus(${Number(order.id)},'completed')">我已取到物品</button>`;
  if (!["pending_payment", "completed", "disputed", "cancelled"].includes(order.status)) actions += `<button class="btn btn-sm btn-warning" type="button" onclick="openDispute(${Number(order.id)})">申请争议</button>`;
  actions += `<button class="btn btn-sm btn-outline" type="button" onclick="viewDetail(${Number(order.itemId)},'page-orders')">查看物品</button>`;
  const contact = sellerView
    ? `买家：${escapeHtml(order.buyerName)}<br>买家联系方式：${escapeHtml(order.buyerContact || "未填写")}`
    : `卖家：${escapeHtml(order.sellerName)}<br>卖家联系方式：${escapeHtml(order.sellerContact || "支付后可见")}`;

  return `
    <div class="order-card">
      <div class="flex-between"><span class="text-xs text-light">订单号：${escapeHtml(order.orderNo)}</span>${orderBadge(order.status)}</div>
      ${orderFlowHtml(order.status)}
      <div class="order-body mt-8">
        <div class="order-img"><i class="fas ${icon(order.itemCategory)}"></i></div>
        <div class="order-info">
          <div class="fw">${escapeHtml(order.itemTitle)}</div>
          <div class="text-sm text-light">${dateTime(order.createdAt)}</div>
          <div class="contact-box text-sm"><b>交易信息</b><br>${contact}<br>取件位置：${escapeHtml(order.pickupLocation)}<br>备注：${escapeHtml(order.note || "无")}</div>
        </div>
        <div class="price">${money(order.amount)}</div>
      </div>
      <div class="role-tip">${order.status === "completed"
        ? sellerView
          ? "交易已完成"
          : "已确认取到，订单完成"
        : sellerView
          ? "卖家视角：放置物品后，请等待买家确认取件。"
          : "买家视角：卖家放置后，请在取到物品时确认。"}</div>
      <div class="order-footer">${actions}</div>
    </div>`;
}

async function payExistingOrder(id) {
  const order = state.currentOrders.find((entry) => Number(entry.id) === Number(id));
  if (!order) return;
  state.pendingOrder = order;
  $("paymentBox").innerHTML = `
    <i class="fas fa-qrcode"></i><h2>模拟支付</h2>
    <p class="text-sm text-light mt-8">确认支付订单 ${escapeHtml(order.orderNo)}</p>
    <div class="price mt-12">${money(order.amount)}</div>
    <button class="btn btn-warning mt-16" type="button" onclick="confirmPayment()"><i class="fas fa-check-circle"></i> 确认支付</button>`;
  navigateTo("page-payment");
}

async function changeOrderStatus(id, status) {
  try {
    await api.updateOrderStatus(id, status);
    showToast(`订单已更新为“${orderStatusText[status]}”。`);
    await renderOrders(state.currentOrderTab);
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

function openDispute(id) {
  const order = state.currentOrders.find((entry) => Number(entry.id) === Number(id));
  if (!order) return;
  $("disputeOrderId").value = id;
  $("disputeOrderInfo").textContent = `订单号：${order.orderNo}｜商品：${order.itemTitle}｜状态：${orderStatusText[order.status]}`;
  $("disputeType").value = "";
  $("disputeDesc").value = "";
  navigateTo("page-dispute");
}

async function submitDispute(event) {
  event.preventDefault();
  const button = event.submitter;
  try {
    await withButton(button, () => api.createDispute({
      orderId: Number($("disputeOrderId").value),
      type: $("disputeType").value,
      description: $("disputeDesc").value.trim()
    }));
    showResult("success", "争议已提交", "管理员将根据订单信息和说明进行处理。", "page-orders");
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function renderAdminDisputes() {
  if (!isAdmin()) return showResult("error", "无权限访问", "只有管理员可以处理争议。");
  const container = $("adminDisputeContainer");
  container.innerHTML = loadingHtml("加载争议");
  const data = await api.listDisputes();
  container.innerHTML = data.disputes?.length ? data.disputes.map((dispute) => `
    <div class="dispute-card">
      <div class="flex-between">
        <div class="fw">${escapeHtml(dispute.itemTitle)}</div>
        <span class="badge ${dispute.status === "pending" ? "badge-warning" : "badge-success"}">${dispute.status === "pending" ? "待处理" : "已处理"}</span>
      </div>
      <div class="text-sm text-light mt-8">订单号：${escapeHtml(dispute.orderNo)} · 申请人：${escapeHtml(dispute.applicantName)} · ${dateTime(dispute.createdAt)}</div>
      <div class="text-sm mt-8 line-height">类型：${escapeHtml(dispute.type)}<br>说明：${escapeHtml(dispute.description)}</div>
      ${dispute.result ? `<div class="text-sm mt-8">处理意见：${escapeHtml(dispute.result)}</div>` : ""}
      <div class="order-footer">
        ${dispute.status === "pending" ? `
          <button class="btn btn-sm btn-danger" type="button" onclick="resolveDispute(${Number(dispute.id)},'同意争议申请，订单已取消','cancelled')">取消订单</button>
          <button class="btn btn-sm btn-outline" type="button" onclick="resolveDispute(${Number(dispute.id)},'已要求双方补充沟通，订单恢复原进度','${escapeHtml(dispute.previousOrderStatus)}')">恢复订单</button>` : ""}
      </div>
    </div>`).join("") : emptyHtml("暂无争议", "fa-check-circle");
}

async function resolveDispute(id, result, orderStatus) {
  try {
    await api.resolveDispute(id, { result, orderStatus });
    showToast("争议已处理。");
    await renderAdminDisputes();
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function renderUsers() {
  if (!isAdmin()) return showResult("error", "无权限访问", "只有管理员可以管理用户。");
  const container = $("userContainer");
  container.innerHTML = loadingHtml("加载用户");
  const data = await api.listUsers();
  container.innerHTML = data.users?.length ? data.users.map((user) => `
    <div class="user-card">
      <div class="flex-between">
        <div>
          <div class="fw">${escapeHtml(user.name)}</div>
          <div class="text-sm text-light">账号：${escapeHtml(user.account)}｜角色：${user.role === "admin" ? "管理员" : "学生"}｜联系方式：${escapeHtml(user.phone || "未填写")}</div>
        </div>
        <span class="badge ${user.status === "active" ? "badge-success" : "badge-danger"}">${user.status === "active" ? "正常" : "禁用"}</span>
      </div>
      <div class="order-footer">
        ${user.role === "admin" ? '<span class="text-xs text-light">管理员不可禁用</span>' : `<button class="btn btn-sm ${user.status === "active" ? "btn-danger" : "btn-secondary"}" type="button" onclick="toggleUser(${Number(user.id)},'${user.status === "active" ? "disabled" : "active"}')">${user.status === "active" ? "禁用用户" : "启用用户"}</button>`}
        <button class="btn btn-sm btn-outline" type="button" onclick="showUserDetail(${Number(user.id)})">查看</button>
      </div>
    </div>`).join("") : emptyHtml("暂无用户");
}

async function toggleUser(id, status) {
  try {
    await api.updateUserStatus(id, status);
    showToast(status === "active" ? "用户已启用。" : "用户已禁用。");
    await renderUsers();
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

async function showUserDetail(id) {
  try {
    const data = await api.getUser(id);
    const user = data.user;
    showResult(
      "info",
      "用户信息",
      `${escapeHtml(user.name)}<br>发布商品：${Number(user.publishCount || 0)} 件<br>买入订单：${Number(user.buyCount || 0)} 笔<br>卖出订单：${Number(user.sellCount || 0)} 笔`,
      "page-users"
    );
  } catch (error) {
    showToast(friendlyError(error), "error");
  }
}

function showResult(type, title, message, returnPage = "page-home") {
  const iconName = { success: "fa-check-circle", error: "fa-times-circle", info: "fa-info-circle" }[type] || "fa-info-circle";
  const color = type === "error" ? "var(--danger)" : type === "success" ? "var(--primary)" : "var(--secondary)";
  $("resultContainer").innerHTML = `
    <div class="pay-box">
      <i class="fas ${iconName}" style="color:${color}"></i>
      <h2>${escapeHtml(title)}</h2>
      <p class="text-sm text-light mt-8 line-height">${message}</p>
      <button class="btn mt-16" type="button" onclick="navigateTo('${returnPage}')">${returnPage === "page-login" ? "返回登录" : returnPage === "page-users" ? "返回用户管理" : returnPage === "page-orders" ? "查看我的交易" : "回到首页"}</button>
    </div>`;
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  $("page-result").classList.add("active");
}

async function initialize() {
  renderCategories();
  updateVisibility();
  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && $("page-login").classList.contains("active")) handleLogin();
  });

  if (!api.getToken()) return;
  try {
    const data = await api.me();
    state.currentUser = data.user;
    state.guestMode = false;
    updateVisibility();
    await navigateTo("page-home");
  } catch {
    api.setToken("");
    state.currentUser = null;
    updateVisibility();
  }
}

initialize();
