/**
 * Pandora Books — Business Dashboard Interactions
 * Zero-dependency vanilla JS, safe to include in PHP templates.
 */

const STORAGE_KEY = "pb-color-scheme";
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const themeButtons = document.querySelectorAll("[data-theme-value]");

function applyTheme(value) {
  const next = value === "light" || value === "dark" ? value : "light dark";
  if (colorSchemeMeta) {
    colorSchemeMeta.content = next;
  }

  themeButtons.forEach((btn) => {
    const isMatch = btn.dataset.themeValue === value;
    btn.setAttribute("aria-pressed", String(isMatch));
  });
}

function initTheme() {
  let saved = "system";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      saved = stored;
    }
  } catch {
    // Ignore storage access errors
  }
  applyTheme(saved);

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const value = btn.dataset.themeValue || "system";
      try {
        if (value === "system") {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          localStorage.setItem(STORAGE_KEY, value);
        }
      } catch {
        // Ignore storage access errors
      }
      applyTheme(value);
    });
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      applyTheme(event.newValue || "system");
    }
  });
}

function initBalancePrivacyToggle() {
  const btn = document.getElementById("toggle-balance-btn");
  const label = document.getElementById("toggle-balance-label");
  const balanceEl = document.getElementById("wallet-balance");
  const submetricsEl = document.getElementById("wallet-submetrics");
  const profitValueEl = document.getElementById("profit-chip-value");
  const profitNoteEl = document.getElementById("profit-chip-note");
  const profitCostEl = document.getElementById("profit-chip-cost");

  if (!btn || !balanceEl || !submetricsEl) return;

  const hideLabel = btn.dataset.hideLabel || "Hide";
  const showLabel = btn.dataset.showLabel || "Show";

  btn.addEventListener("click", () => {
    const isHidden = btn.getAttribute("aria-pressed") === "true";
    const nextHidden = !isHidden;

    btn.setAttribute("aria-pressed", String(nextHidden));
    btn.setAttribute("aria-label", nextHidden ? "Show business balance" : "Hide business balance");
    if (label) label.textContent = nextHidden ? showLabel : hideLabel;

    balanceEl.textContent = nextHidden ? (balanceEl.dataset.hiddenText || "••••••") : (balanceEl.dataset.raw || "$42,850.00");
    submetricsEl.textContent = nextHidden ? (submetricsEl.dataset.hiddenText || "AR •••• • AP ••••") : (submetricsEl.dataset.raw || "AR $8,420 • AP $3,150");

    if (profitValueEl) profitValueEl.textContent = nextHidden ? "•••••" : (profitValueEl.dataset.raw || "$18,450.00");
    if (profitNoteEl) profitNoteEl.textContent = nextHidden ? "Profit hidden (Tap to view)" : (profitNoteEl.dataset.raw || profitNoteEl.textContent);
    if (profitCostEl) profitCostEl.textContent = nextHidden ? "Cost: $••,•••" : (profitCostEl.dataset.raw || profitCostEl.textContent);
  });
}

function initCatalogFilter() {
  const filterBtns = document.querySelectorAll(".filter-pill[data-category]");
  const searchInput = document.getElementById("catalog-search");
  const searchForm = document.getElementById("home-search-form");
  const getCards = () => document.querySelectorAll("#catalog-grid .item-card, #sales-list .sale-record-card, #vendors-list [data-vendor-card], #admin-ledger-list [data-ledger-row], #expenses-list [data-expense-card], #customers-list [data-customer-card], #tickets-list [data-ticket-card]");

  let activeCategory = "all";
  let searchQuery = "";

  function updateCards() {
    const q = searchQuery.trim().toLowerCase();
    getCards().forEach((card) => {
      const categories = (card.dataset.category || "").split(/\s+/);
      const matchesCat = activeCategory === "all" || categories.includes(activeCategory);
      const text = card.textContent?.toLowerCase() || "";
      const matchesQuery = !q || text.includes(q);
      const matches = matchesCat && matchesQuery;
      card.dataset.filterMatch = String(matches);
      card.hidden = !matches;
    });
    document.dispatchEvent(new CustomEvent("catalog:filterchange"));
  }

  document.addEventListener("catalog:itemupdate", updateCards);

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.dataset.category || "all";
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      updateCards();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      updateCards();
    });
  }

  if (searchForm) {
    searchForm.addEventListener("submit", (event) => {
      // Prevent page reload on static demo; remove this line when wired to search.php
      event.preventDefault();
      updateCards();
    });
  }
}

const VENDOR_CATEGORY_STORAGE_KEY = "pb-vendor-categories";
const VENDOR_FALLBACK_CATEGORY = { id: "general", name: "General" };
const DEFAULT_VENDOR_CATEGORIES = [
  { id: "electronics", name: "Electronics" },
  { id: "accessories", name: "Accessories" },
  { id: "office-supplies", name: "Office Supplies" },
  { id: "professional-services", name: "Professional Services" },
  { id: "subscriptions", name: "Subscriptions" },
];
// Sample usage for the standalone Categories page; the inventory page counts
// the live catalog grid instead.
const VENDOR_CATEGORY_SAMPLE_COUNTS = {
  electronics: 1,
  accessories: 1,
  "office-supplies": 1,
  "professional-services": 2,
  subscriptions: 1,
};
const CATEGORY_ICON_SVG =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><circle cx="7" cy="7" r="1.5"/></svg>';

function loadVendorCategories() {
  try {
    const raw = localStorage.getItem(VENDOR_CATEGORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.name === "string" &&
            item.id !== VENDOR_FALLBACK_CATEGORY.id,
        );
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_VENDOR_CATEGORIES.map((item) => ({ ...item }));
}

function saveVendorCategories(categories) {
  try {
    localStorage.setItem(VENDOR_CATEGORY_STORAGE_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage access errors
  }
}

function initVendorCategories() {
  const manageList = document.getElementById("manage-category-list");
  const pageList = document.getElementById("category-page-list");
  const categorySelect = document.getElementById("item-category");
  if (!manageList && !pageList && !categorySelect) return;

  const listContainers = Array.from(document.querySelectorAll("[data-category-list]"));
  const emptyNotes = Array.from(document.querySelectorAll("[data-category-empty]"));
  const formDialog = document.getElementById("category-form-dialog");
  const form = document.getElementById("category-form");
  const formTitle = document.getElementById("category-form-title");
  const nameInput = document.getElementById("category-name");
  const editIdField = document.getElementById("category-edit-id");
  const saveBtn = document.getElementById("save-category-btn");
  const openNewBtns = [document.getElementById("open-new-category-btn"), document.getElementById("manage-add-category-btn")];
  const closeFormBtns = [document.getElementById("close-category-dialog"), document.getElementById("cancel-category-dialog")];
  const manageDialog = document.getElementById("manage-categories-dialog");
  const openManageBtn = document.getElementById("open-manage-categories-btn");
  const closeManageBtn = document.getElementById("close-manage-categories");

  let categories = loadVendorCategories();

  function countCategoryItems(id) {
    const grid = document.getElementById("catalog-grid");
    if (grid) {
      return grid.querySelectorAll(`[data-item-category="${id}"]`).length;
    }
    return VENDOR_CATEGORY_SAMPLE_COUNTS[id] || 0;
  }

  function showCategoryToast(message) {
    const toast = document.getElementById("category-status-toast") || document.getElementById("inventory-status-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
  }

  function syncCategorySelect() {
    if (!categorySelect) return;
    const previous = categorySelect.value;
    const options = [VENDOR_FALLBACK_CATEGORY, ...categories].map((cat) => {
      const option = document.createElement("option");
      option.value = cat.id;
      option.textContent = cat.name;
      return option;
    });
    categorySelect.replaceChildren(...options);
    categorySelect.value = options.some((option) => option.value === previous) ? previous : VENDOR_FALLBACK_CATEGORY.id;
  }

  function syncItemCards() {
    const namesById = new Map(categories.map((cat) => [cat.id, cat.name]));
    document.querySelectorAll("#catalog-grid [data-item-category]").forEach((card) => {
      const id = card.dataset.itemCategory;
      const label = card.querySelector(".item-category-label");
      if (namesById.has(id)) {
        if (label) label.textContent = namesById.get(id);
        return;
      }
      if (id !== VENDOR_FALLBACK_CATEGORY.id) {
        card.dataset.itemCategory = VENDOR_FALLBACK_CATEGORY.id;
        if (label) label.textContent = VENDOR_FALLBACK_CATEGORY.name;
      }
    });
  }

  function updateCategorySummary() {
    const total = categories.length;
    const tagged = categories.reduce((sum, cat) => sum + countCategoryItems(cat.id), 0);
    const unused = categories.filter((cat) => countCategoryItems(cat.id) === 0).length;

    document.querySelectorAll("[data-category-total]").forEach((el) => {
      el.textContent = String(total);
    });
    document.querySelectorAll("[data-category-count]").forEach((el) => {
      el.textContent = `${total} categor${total === 1 ? "y" : "ies"}`;
    });
    document.querySelectorAll("[data-category-items]").forEach((el) => {
      el.textContent = String(tagged);
    });
    document.querySelectorAll("[data-category-unused]").forEach((el) => {
      el.textContent = `${unused} unused`;
    });
  }

  function buildCategoryRow(category) {
    const count = countCategoryItems(category.id);
    const row = document.createElement("article");
    row.className = "vendor-category-row";
    row.dataset.categoryRow = "";
    row.dataset.categoryId = category.id;

    const icon = document.createElement("span");
    icon.className = "vendor-category-row-icon";
    icon.innerHTML = CATEGORY_ICON_SVG;

    const info = document.createElement("div");
    info.className = "vendor-category-row-info";
    const name = document.createElement("h3");
    name.className = "vendor-category-row-name";
    name.textContent = category.name;
    const meta = document.createElement("p");
    meta.className = "vendor-category-row-meta";
    meta.textContent = count === 0 ? "Not used yet" : `${count} item${count === 1 ? "" : "s"} tagged`;
    info.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "vendor-category-row-actions";
    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "item-action-btn";
    editBtn.dataset.editCategory = "";
    editBtn.textContent = "Edit";
    editBtn.setAttribute("aria-label", `Edit category ${category.name}`);
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "item-delete-btn";
    deleteBtn.dataset.deleteCategory = "";
    deleteBtn.textContent = "Delete";
    deleteBtn.setAttribute("aria-label", `Delete category ${category.name}`);
    actions.append(editBtn, deleteBtn);

    row.append(icon, info, actions);
    return row;
  }

  function renderVendorCategories() {
    listContainers.forEach((container) => {
      container.replaceChildren(...categories.map(buildCategoryRow));
    });
    emptyNotes.forEach((note) => {
      note.hidden = categories.length > 0;
    });
    updateCategorySummary();
  }

  function openCategoryForm(categoryId) {
    if (!formDialog || !form) return;
    const editing = categoryId ? categories.find((cat) => cat.id === categoryId) : null;
    if (formTitle) formTitle.textContent = editing ? "Edit Category" : "New Category";
    if (saveBtn) saveBtn.textContent = editing ? "Save Changes" : "Create Category";
    if (editIdField) editIdField.value = editing ? editing.id : "";
    if (nameInput) {
      nameInput.value = editing ? editing.name : "";
      nameInput.setCustomValidity("");
    }
    formDialog.showModal();
    nameInput?.focus();
    nameInput?.select();
  }

  function slugifyCategoryName(name, taken) {
    const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "category";
    let id = base;
    let suffix = 2;
    while (taken.has(id) || id === VENDOR_FALLBACK_CATEGORY.id) {
      id = `${base}-${suffix}`;
      suffix += 1;
    }
    return id;
  }

  syncCategorySelect();
  syncItemCards();
  renderVendorCategories();

  openManageBtn?.addEventListener("click", () => {
    syncItemCards();
    renderVendorCategories();
    manageDialog?.showModal();
  });
  closeManageBtn?.addEventListener("click", () => manageDialog?.close());

  openNewBtns.forEach((btn) => {
    btn?.addEventListener("click", () => openCategoryForm(""));
  });

  closeFormBtns.forEach((btn) => {
    btn?.addEventListener("click", () => formDialog?.close());
  });

  nameInput?.addEventListener("input", () => nameInput.setCustomValidity(""));

  listContainers.forEach((container) => {
    container.addEventListener("click", (event) => {
      const row = event.target.closest("[data-category-row]");
      if (!row) return;
      const category = categories.find((cat) => cat.id === row.dataset.categoryId);
      if (!category) return;

      if (event.target.closest("[data-edit-category]")) {
        openCategoryForm(category.id);
        return;
      }

      if (event.target.closest("[data-delete-category]")) {
        const count = countCategoryItems(category.id);
        const message =
          count > 0
            ? `Delete "${category.name}"? ${count} item${count === 1 ? "" : "s"} will move to ${VENDOR_FALLBACK_CATEGORY.name}.`
            : `Delete "${category.name}"?`;
        if (!window.confirm(message)) return;

        categories = categories.filter((cat) => cat.id !== category.id);
        saveVendorCategories(categories);
        syncCategorySelect();
        syncItemCards();
        renderVendorCategories();
        showCategoryToast(`Deleted category: ${category.name}.`);
      }
    });
  });

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!nameInput || !form.reportValidity()) return;

    const name = nameInput.value.trim().replace(/\s+/g, " ");
    if (!name) {
      nameInput.setCustomValidity("Enter a category name.");
      nameInput.reportValidity();
      return;
    }

    const editingId = editIdField?.value || "";
    const duplicate = categories.find((cat) => cat.id !== editingId && cat.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      nameInput.setCustomValidity("That category already exists.");
      nameInput.reportValidity();
      return;
    }

    if (editingId) {
      const editing = categories.find((cat) => cat.id === editingId);
      if (!editing) return;
      editing.name = name;
      saveVendorCategories(categories);
      syncCategorySelect();
      syncItemCards();
      renderVendorCategories();
      showCategoryToast(`Renamed category to ${name}.`);
    } else {
      const taken = new Set(categories.map((cat) => cat.id));
      categories = [...categories, { id: slugifyCategoryName(name, taken), name }];
      saveVendorCategories(categories);
      syncCategorySelect();
      renderVendorCategories();
      showCategoryToast(`Added category: ${name}.`);
    }

    form.reset();
    formDialog?.close();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== VENDOR_CATEGORY_STORAGE_KEY) return;
    categories = loadVendorCategories();
    syncCategorySelect();
    syncItemCards();
    renderVendorCategories();
  });
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount);
}

function formatWhatsAppReceipt(customer, invNumber, statusText, items, totalFormatted, isUnpaid) {
  const settings = typeof loadVendorSettings === "function" ? loadVendorSettings() : null;
  const storeName = settings?.storeName || "Northstar Studio LLC";
  const footerLine = settings?.receiptFooter || "Thank you for your business!";
  const heading = isUnpaid ? `*Invoice ${invNumber}*` : `*Receipt ${invNumber}*`;
  const totalLabel = isUnpaid ? `*Total Due: ${totalFormatted}*` : `*Total: ${totalFormatted}*`;
  const closing = isUnpaid
    ? "Please reply with your payment confirmation. Thank you!"
    : footerLine;
  const lines = items.map((item) => `• ${item.name} ×${item.qty} — ${item.subtotal}`).join("\n");

  return [
    `*${storeName} — Pandora Books*`,
    heading,
    `Status: ${statusText}`,
    "",
    `Customer: ${customer}`,
    "Items:",
    lines,
    "",
    totalLabel,
    "",
    closing,
  ].join("\n");
}

function buildWhatsAppUrl(phone, customer, invNumber, statusText, items, totalFormatted, isUnpaid) {
  const digits = (phone || "").replace(/\D/g, "");
  const msg = formatWhatsAppReceipt(customer, invNumber, statusText, items, totalFormatted, isUnpaid);
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(msg)}`;
}

// Demo catalog/customers mirror inventory.html and customers.html; wire to server data for production.
const SALE_CATALOG = [
  { sku: "SKU-1042", name: "Wireless POS Terminal", categoryId: "electronics", type: "product", cost: 180, price: 289, stock: 4, reorder: 10 },
  { sku: "SKU-3190", name: "Ergonomic Aluminum Stand", categoryId: "accessories", type: "product", cost: 42, price: 79, stock: 46, reorder: 10 },
  { sku: "SKU-8821", name: "Thermal Receipt Paper (10-Pack)", categoryId: "office-supplies", type: "product", cost: 14, price: 24, stock: 0, reorder: 15 },
  { sku: "SVC-204", name: "Cloud Architecture Consulting", categoryId: "professional-services", type: "service", price: 145, unit: "/hr" },
  { sku: "SVC-512", name: "UX & Accessibility Audit", categoryId: "professional-services", type: "service", price: 1850, unit: "/pkg" },
  { sku: "SUB-089", name: "Managed Hosting Retainer", categoryId: "subscriptions", type: "subscription", price: 450, unit: "/mo" },
];

const SALE_CUSTOMERS = [
  { id: "acme", name: "Acme Studio", phone: "+1 555-0192", balance: 2008, tier: "Regular Customer" },
  { id: "bluewave", name: "Bluewave Cafe", phone: "+1 555-0148", balance: 0, tier: "Regular Customer" },
  { id: "brightline", name: "Brightline Co.", phone: "+1 555-0133", balance: 580, tier: "Credit Customer" },
  { id: "nova", name: "Nova Retail", phone: "+1 555-0177", balance: 0, tier: "VIP Customer" },
];

const SALE_PAYMENT_METHODS = {
  Transfer: { name: "Bank Transfer" },
  Cash: { name: "Cash" },
  Card: { name: "POS / Card" },
  Invoice: { name: "Owed / Credit" },
};

const SALE_PAYMENT_ICON_SVG = {
  Transfer: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/></svg>',
  Cash: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  Card: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M6 15h4"/></svg>',
  Invoice: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6l-1 2.5h-4L9 3Z"/><path d="M7.2 5.5h9.6A5.2 5.2 0 0 1 22 10.7v3.8A5.5 5.5 0 0 1 16.5 20h-9A5.5 5.5 0 0 1 2 14.5v-3.8a5.2 5.2 0 0 1 5.2-5.2Z"/><path d="M12 9v6M14 10.5c0-.8-.9-1.4-2-1.4s-2 .6-2 1.4.9 1.1 2 1.4 2 .7 2 1.5-.9 1.4-2 1.4-2-.6-2-1.4"/></svg>',
};

function formatCompactMoney(amount) {
  const isInteger = Number.isInteger(amount);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: isInteger ? 0 : 2,
    maximumFractionDigits: isInteger ? 0 : 2,
  }).format(amount);
}

function formatSaleDate(date = new Date()) {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function initRecordSale() {
  const dialog = document.getElementById("record-sale-dialog");
  const form = document.getElementById("record-sale-form");
  if (!dialog || !form) return;

  const openBtns = document.querySelectorAll("[data-open-sale]");
  const backBtn = document.getElementById("close-sale-dialog");
  const panels = Array.from(form.querySelectorAll("[data-sale-panel]"));
  const footerBlocks = Array.from(form.querySelectorAll("[data-sale-footer]"));
  const stepButtons = Array.from(form.querySelectorAll("[data-sale-step]"));
  const nextButtons = Array.from(form.querySelectorAll("[data-sale-next]"));
  const submitBtn = document.getElementById("submit-sale-btn");
  const draftBtn = document.getElementById("draft-sale-btn");
  const notificationsBtn = form.querySelector("[data-sale-notifications]");
  const notificationsPopover = document.getElementById("notifications-popover");

  const productList = form.querySelector("[data-sale-product-list]");
  const chipsEl = form.querySelector("[data-sale-chips]");
  const productSearch = form.querySelector("[data-sale-product-search]");
  const micBtn = form.querySelector("[data-sale-mic]");

  const selectedCountEl = form.querySelector("[data-sale-selected-count]");
  const step1TotalEl = form.querySelector("[data-sale-step1-total]");
  const step1ItemsEl = form.querySelector("[data-sale-step1-items]");

  const summaryLabelEl = form.querySelector("[data-sale-step2-items-label]");
  const summaryLinesEl = form.querySelector("[data-sale-summary-lines]");
  const summaryTotalEl = form.querySelector("[data-sale-summary-total]");

  const customerSearch = form.querySelector("[data-sale-customer-search]");
  const customerCard = form.querySelector("[data-sale-customer-card]");
  const customerNameEl = form.querySelector("[data-sale-customer-name]");
  const customerPhoneEl = form.querySelector("[data-sale-customer-phone]");
  const customerNoteEl = form.querySelector("[data-sale-customer-note]");
  const customerTierEl = form.querySelector("[data-sale-customer-tier]");
  const customerListEl = form.querySelector("[data-sale-customer-list]");
  const changeCustomerBtn = form.querySelector("[data-sale-change-customer]");
  const addCustomerBtn = form.querySelector("[data-sale-add-customer]");
  const newCustomerBox = form.querySelector("[data-sale-new-customer]");
  const newNameInput = form.querySelector("[data-sale-new-name]");
  const newPhoneInput = form.querySelector("[data-sale-new-phone]");
  const saveCustomerBtn = form.querySelector("[data-sale-save-customer]");
  const cancelCustomerBtn = form.querySelector("[data-sale-cancel-customer]");

  const methodRadios = Array.from(form.querySelectorAll('input[name="payment_method"]'));
  const statusRadios = Array.from(form.querySelectorAll('input[name="payment_status"]'));
  const paidPillAmountEl = form.querySelector("[data-sale-paid-pill-amount]");
  const partField = form.querySelector("[data-sale-part-field]");
  const amountPaidInput = form.querySelector("[data-sale-amount-paid]");
  const partBalanceEl = form.querySelector("[data-sale-part-balance]");

  const step2TotalEl = form.querySelector("[data-sale-step2-total]");
  const step2CustomerEl = form.querySelector("[data-sale-step2-customer]");

  const bannerEl = form.querySelector("[data-sale-banner]");
  const bannerIconEl = form.querySelector("[data-sale-banner-icon]");
  const bannerTitleEl = form.querySelector("[data-sale-banner-title]");
  const bannerBadgeEl = form.querySelector("[data-sale-banner-badge]");
  const bannerAmountEl = form.querySelector("[data-sale-banner-amount]");
  const bannerSubEl = form.querySelector("[data-sale-banner-sub]");
  const reviewItemsLabelEl = form.querySelector("[data-sale-review-items-label]");
  const reviewLinesEl = form.querySelector("[data-sale-review-lines]");
  const reviewSubtotalEl = form.querySelector("[data-sale-review-subtotal]");
  const reviewDiscountEl = form.querySelector("[data-sale-review-discount]");
  const reviewPaidEl = form.querySelector("[data-sale-review-paid]");
  const reviewTotalEl = form.querySelector("[data-sale-review-total]");
  const reviewCustomerEl = form.querySelector("[data-sale-review-customer]");
  const reviewCustomerNoteEl = form.querySelector("[data-sale-review-customer-note]");
  const reviewCustomerTierEl = form.querySelector("[data-sale-review-customer-tier]");
  const reviewStockEl = form.querySelector("[data-sale-review-stock]");
  const reviewLedgerEl = form.querySelector("[data-sale-review-ledger]");

  const customerHidden = document.getElementById("sale-customer");
  const whatsappHidden = document.getElementById("sale-whatsapp");
  const orderInputs = document.getElementById("sale-order-inputs");
  const saleActionInput = document.getElementById("sale-action");

  const statusToast = document.getElementById("sale-status-toast");
  const activityList = document.getElementById("activity-list");
  const salesList = document.getElementById("sales-list");
  const balanceEl = document.getElementById("wallet-balance");
  const submetricsEl = document.getElementById("wallet-submetrics");
  const balanceToggleBtn = document.getElementById("toggle-balance-btn");
  const targetText = document.getElementById("revenue-target-text");
  const targetProgress = document.getElementById("revenue-target-progress");

  if (!productList) return;

  let customers = SALE_CUSTOMERS.map((customer) => ({ ...customer }));
  const defaultCustomerId = SALE_CUSTOMERS[0].id;
  const categoryNames = (() => {
    const list = typeof loadVendorCategories === "function" ? loadVendorCategories() : DEFAULT_VENDOR_CATEGORIES;
    return new Map(list.map((cat) => [cat.id, cat.name]));
  })();
  const categoryIds = Array.from(new Set(SALE_CATALOG.map((product) => product.categoryId)));
  const categoryLabel = (id) => categoryNames.get(id) || VENDOR_FALLBACK_CATEGORY.name;

  let cashBalance = 42850;
  let arBalance = 8420;
  const apBalance = 3150;
  let monthlyRevenue = 38400;
  const monthlyGoal = 50000;
  let invoiceSeq = 2051;

  const state = {
    step: 1,
    selected: new Map(),
    category: "all",
    query: "",
    customer: customers[0] || null,
    customerQuery: "",
    addingCustomer: false,
    paymentMethod: "Transfer",
    paymentStatus: "paid",
  };

  const getQty = (sku) => state.selected.get(sku) || 0;
  const getMaxQty = (product) => (product.type === "product" ? product.stock : Infinity);

  function getSummary() {
    const items = [];
    let total = 0;
    let units = 0;
    let stockUnits = 0;

    SALE_CATALOG.forEach((product) => {
      const qty = getQty(product.sku);
      if (qty <= 0) return;
      const lineTotal = product.price * qty;
      total += lineTotal;
      units += qty;
      if (product.type === "product") stockUnits += qty;
      items.push({
        sku: product.sku,
        name: product.name,
        qty,
        unitPrice: product.price,
        subtotal: formatMoney(lineTotal),
      });
    });

    return {
      items,
      total,
      units,
      stockUnits,
      formatted: formatMoney(total),
      itemsSummary: items.map((item) => `${item.name} ×${item.qty}`).join(", "),
    };
  }

  function getPaidAmount(summary) {
    if (state.paymentStatus === "paid") return summary.total;
    if (state.paymentStatus === "part") {
      const raw = parseFloat(String(amountPaidInput?.value || "").replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(raw)) return 0;
      return Math.min(Math.max(raw, 0), summary.total);
    }
    return 0;
  }

  function syncHiddenInputs(summary) {
    if (customerHidden) customerHidden.value = state.customer?.name || "";
    if (whatsappHidden) whatsappHidden.value = state.customer?.phone || "";
    if (!orderInputs) return;
    orderInputs.replaceChildren();
    summary.items.forEach((item) => {
      const skuInput = document.createElement("input");
      skuInput.type = "hidden";
      skuInput.name = "item_sku[]";
      skuInput.value = item.sku;
      const qtyInput = document.createElement("input");
      qtyInput.type = "hidden";
      qtyInput.name = "quantity[]";
      qtyInput.value = String(item.qty);
      orderInputs.append(skuInput, qtyInput);
    });
  }

  function renderChips() {
    if (!chipsEl) return;
    chipsEl.replaceChildren();
    const makeChip = (id, label) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sale-chip";
      btn.dataset.saleCategory = id;
      btn.setAttribute("aria-pressed", String(state.category === id));
      btn.textContent = label;
      chipsEl.append(btn);
    };
    makeChip("all", "All");
    categoryIds.forEach((id) => makeChip(id, categoryLabel(id)));
  }

  function getFilteredProducts() {
    const q = state.query.trim().toLowerCase();
    return SALE_CATALOG.filter((product) => {
      if (state.category !== "all" && product.categoryId !== state.category) return false;
      if (!q) return true;
      const haystack = `${product.name} ${product.sku} ${categoryLabel(product.categoryId)}`.toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderProducts(focusHint) {
    const products = getFilteredProducts();
    productList.replaceChildren();

    if (!products.length) {
      const empty = document.createElement("p");
      empty.className = "sale-product-empty";
      empty.textContent = "No products match your search.";
      productList.append(empty);
    } else {
      products.forEach((product) => {
        const qty = getQty(product.sku);
        const isProduct = product.type === "product";
        const outOfStock = isProduct && product.stock <= 0;
        const lowStock = isProduct && product.stock > 0 && product.stock <= product.reorder;
        const maxed = isProduct && qty >= product.stock;

        const card = document.createElement("article");
        card.className = "sale-product-card";
        card.dataset.sku = product.sku;
        if (qty > 0) card.dataset.selected = "true";

        const info = document.createElement("div");
        info.className = "sale-product-info";

        const name = document.createElement("h3");
        name.className = "sale-product-name";
        name.textContent = product.name;

        const meta = document.createElement("p");
        meta.className = "sale-product-meta";
        if (isProduct) {
          meta.textContent = `Cost ${formatCompactMoney(product.cost)} · Sells ${formatCompactMoney(product.price)}`;
        } else {
          const typeLabel = product.type === "subscription" ? "Subscription" : "Service";
          meta.textContent = `Sells ${formatCompactMoney(product.price)}${product.unit || ""} · ${typeLabel}`;
        }

        const stock = document.createElement("p");
        stock.className = "sale-product-stock";
        if (isProduct) {
          stock.append(document.createTextNode(`Stock: ${product.stock} unit${product.stock === 1 ? "" : "s"}`));
          if (outOfStock || lowStock) {
            const flag = document.createElement("span");
            flag.className = "is-low";
            flag.textContent = outOfStock ? "Out of stock" : "Low stock";
            stock.append(document.createTextNode(" · "), flag);
          }
        } else {
          stock.textContent = product.type === "subscription" ? "Recurring monthly" : "No stock tracking";
        }

        info.append(name, meta, stock);

        const action = document.createElement("div");
        action.className = "sale-product-action";

        if (qty > 0) {
          const stepper = document.createElement("div");
          stepper.className = "sale-stepper";

          const dec = document.createElement("button");
          dec.type = "button";
          dec.className = "sale-stepper-btn";
          dec.dataset.saleAction = "dec";
          dec.setAttribute("aria-label", `Remove one ${product.name}`);
          dec.textContent = "−";

          const count = document.createElement("span");
          count.className = "sale-stepper-count";
          count.textContent = String(qty);

          const inc = document.createElement("button");
          inc.type = "button";
          inc.className = "sale-stepper-btn";
          inc.dataset.saleAction = "inc";
          inc.setAttribute("aria-label", `Add one more ${product.name}`);
          inc.disabled = maxed;
          inc.textContent = "+";

          stepper.append(dec, count, inc);

          const hint = document.createElement("span");
          hint.className = "sale-product-hint";
          hint.textContent = `${qty} selected`;
          action.append(stepper, hint);
        } else {
          const add = document.createElement("button");
          add.type = "button";
          add.className = "sale-add-btn";
          add.dataset.saleAction = "add";
          add.setAttribute("aria-label", outOfStock ? `${product.name} is out of stock` : `Add ${product.name}`);
          add.disabled = outOfStock;
          add.textContent = "+";

          const hint = document.createElement("span");
          hint.className = "sale-product-hint";
          hint.textContent = outOfStock ? "Out of stock" : isProduct ? `${product.stock} in stock` : "Tap to add";
          action.append(add, hint);
        }

        card.append(info, action);
        productList.append(card);
      });
    }

    if (focusHint?.sku) {
      const target = productList.querySelector(
        `.sale-product-card[data-sku="${focusHint.sku}"] [data-sale-action="${focusHint.action}"]`,
      );
      target?.focus();
    }
  }

  function updateStep1Footer(summary) {
    if (selectedCountEl) selectedCountEl.textContent = `${summary.units} item${summary.units === 1 ? "" : "s"} selected`;
    if (step1TotalEl) step1TotalEl.textContent = summary.formatted;
    if (step1ItemsEl) {
      step1ItemsEl.textContent = summary.items.length
        ? summary.items.map((item) => `${item.qty} × ${item.name}`).join(", ")
        : "No items selected";
    }
    const next = form.querySelector('[data-sale-next="2"]');
    if (next) next.disabled = summary.items.length === 0;
  }

  function renderItemLines(container, items, { withUnit = false } = {}) {
    if (!container) return;
    container.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "sale-item-line";

      const main = document.createElement("div");
      main.className = "sale-item-line-main";

      const name = document.createElement("span");
      name.className = "sale-item-line-name";
      name.textContent = `${item.qty} × ${item.name}`;
      main.append(name);

      if (withUnit) {
        const sub = document.createElement("span");
        sub.className = "sale-item-line-sub";
        sub.textContent = `${formatMoney(item.unitPrice)} each`;
        main.append(sub);
      }

      const price = document.createElement("span");
      price.className = "sale-item-line-price";
      price.textContent = item.subtotal;

      row.append(main, price);
      container.append(row);
    });
  }

  function updateStep2Summary(summary) {
    if (summaryLabelEl) summaryLabelEl.textContent = `Items Selected (${summary.units})`;
    renderItemLines(summaryLinesEl, summary.items);
    if (summaryTotalEl) summaryTotalEl.textContent = summary.formatted;
    if (step2TotalEl) step2TotalEl.textContent = summary.formatted;
    if (paidPillAmountEl) paidPillAmountEl.textContent = summary.formatted;
  }

  function renderCustomerList() {
    if (!customerListEl) return;
    const q = state.customerQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const matches = customers.filter((customer) => {
      if (!q) return true;
      const nameMatch = customer.name.toLowerCase().includes(q);
      const phoneDigits = (customer.phone || "").replace(/\D/g, "");
      const phoneMatch = qDigits ? phoneDigits.includes(qDigits) : false;
      return nameMatch || phoneMatch;
    });

    customerListEl.replaceChildren();
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "sale-product-empty";
      empty.textContent = "No customers match your search.";
      customerListEl.append(empty);
      return;
    }

    matches.forEach((customer) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sale-customer-option";
      btn.dataset.customerId = customer.id;

      const main = document.createElement("span");
      main.className = "sale-customer-option-main";
      const name = document.createElement("span");
      name.className = "sale-customer-option-name";
      name.textContent = customer.name;
      const meta = document.createElement("span");
      meta.className = "sale-customer-option-meta";
      meta.textContent = customer.phone || "No phone";
      main.append(name, meta);
      btn.append(main);

      if (customer.balance > 0) {
        const balance = document.createElement("span");
        balance.className = "sale-customer-option-balance";
        balance.textContent = `${formatMoney(customer.balance)} owed`;
        btn.append(balance);
      }

      customerListEl.append(btn);
    });
  }

  function updateCustomerUI() {
    const customer = state.customer;
    const hasQuery = state.customerQuery.trim().length > 0;

    if (customerHidden) customerHidden.value = customer?.name || "";
    if (whatsappHidden) whatsappHidden.value = customer?.phone || "";

    if (customerCard) {
      customerCard.hidden = !customer || hasQuery;
      if (customer) {
        if (customerNameEl) customerNameEl.textContent = customer.name;
        if (customerPhoneEl) customerPhoneEl.textContent = customer.phone || "No phone on file";
        if (customerNoteEl) {
          customerNoteEl.hidden = !(customer.balance > 0);
          customerNoteEl.textContent = customer.balance > 0
            ? `${formatMoney(customer.balance)} owed from last sale (unchanged)`
            : "";
        }
        if (customerTierEl) {
          customerTierEl.hidden = !customer.tier;
          customerTierEl.textContent = customer.tier || "";
        }
      }
    }

    const showList = hasQuery || !customer;
    if (customerListEl) {
      customerListEl.hidden = !showList;
      if (showList) renderCustomerList();
    }

    if (customerSearch && customerSearch.value !== state.customerQuery) {
      customerSearch.value = state.customerQuery;
    }
    if (addCustomerBtn) addCustomerBtn.setAttribute("aria-expanded", String(state.addingCustomer));
    if (newCustomerBox) newCustomerBox.hidden = !state.addingCustomer;
    if (step2CustomerEl) step2CustomerEl.textContent = customer ? customer.name : "Select customer";

    const next = form.querySelector('[data-sale-next="3"]');
    if (next) next.disabled = getSummary().items.length === 0 || !customer;

    if (reviewCustomerEl) {
      reviewCustomerEl.textContent = customer
        ? `${customer.name}${customer.phone ? ` · ${customer.phone}` : ""}`
        : "No customer selected";
    }
    if (reviewCustomerNoteEl) {
      reviewCustomerNoteEl.hidden = !(customer && customer.balance > 0);
      reviewCustomerNoteEl.textContent = customer?.balance > 0
        ? `${formatMoney(customer.balance)} owed from last sale (unchanged)`
        : "";
    }
    if (reviewCustomerTierEl) {
      reviewCustomerTierEl.hidden = !customer?.tier;
      reviewCustomerTierEl.textContent = customer?.tier || "";
    }
  }

  function setPaymentMethod(value) {
    state.paymentMethod = value;
    methodRadios.forEach((radio) => {
      radio.checked = radio.value === value;
    });
  }

  function setPaymentStatus(value) {
    state.paymentStatus = value;
    statusRadios.forEach((radio) => {
      radio.checked = radio.value === value;
    });
  }

  function updateReview(summary) {
    const method = SALE_PAYMENT_METHODS[state.paymentMethod] || SALE_PAYMENT_METHODS.Transfer;
    const paidAmount = getPaidAmount(summary);
    const owed = Math.max(0, summary.total - paidAmount);
    const status = state.paymentStatus;
    const statusLabel = status === "paid" ? "Paid in Full" : status === "part" ? "Part Payment" : "Not Paid / Debt";

    if (bannerEl) bannerEl.dataset.tone = status === "paid" ? "paid" : "pending";
    if (bannerTitleEl) bannerTitleEl.textContent = `${method.name} · ${statusLabel}`;
    if (bannerIconEl) bannerIconEl.innerHTML = SALE_PAYMENT_ICON_SVG[state.paymentMethod] || SALE_PAYMENT_ICON_SVG.Transfer;
    if (bannerBadgeEl) {
      bannerBadgeEl.textContent = status === "paid" ? "✓ Payment Verified" : status === "part" ? "Part Paid" : "Unpaid";
    }
    if (bannerAmountEl) bannerAmountEl.textContent = formatMoney(status === "part" ? paidAmount : summary.total);
    if (bannerSubEl) {
      if (status === "paid") {
        if (state.paymentMethod === "Cash") bannerSubEl.textContent = "Collected in cash at the counter";
        else if (state.paymentMethod === "Card") bannerSubEl.textContent = "Card payment approved at the counter";
        else bannerSubEl.textContent = "Received into Northstar Studio LLC account";
      } else if (status === "part") {
        bannerSubEl.textContent = `Balance of ${formatMoney(owed)} due from customer`;
      } else {
        bannerSubEl.textContent = `${formatMoney(summary.total)} added to customer receivables (AR)`;
      }
    }

    if (reviewItemsLabelEl) reviewItemsLabelEl.textContent = `Items (${summary.units})`;
    renderItemLines(reviewLinesEl, summary.items, { withUnit: true });
    if (reviewSubtotalEl) reviewSubtotalEl.textContent = summary.formatted;
    if (reviewDiscountEl) reviewDiscountEl.textContent = formatMoney(0);
    if (reviewPaidEl) reviewPaidEl.textContent = formatMoney(paidAmount);
    if (reviewTotalEl) reviewTotalEl.textContent = summary.formatted;

    if (reviewStockEl) {
      reviewStockEl.textContent = summary.stockUnits > 0
        ? `${summary.stockUnits} unit${summary.stockUnits === 1 ? "" : "s"} will be deducted from inventory`
        : "No physical stock changes for this sale";
    }
    if (reviewLedgerEl) reviewLedgerEl.textContent = `Today's Sales · ${formatSaleDate()}`;
  }

  function updatePaymentFields(summary) {
    if (paidPillAmountEl) paidPillAmountEl.textContent = summary.formatted;
    if (partField) partField.hidden = state.paymentStatus !== "part";
    if (partBalanceEl) {
      const paid = getPaidAmount(summary);
      const due = Math.max(0, summary.total - paid);
      partBalanceEl.hidden = state.paymentStatus !== "part";
      partBalanceEl.textContent = state.paymentStatus === "part" ? `Balance due: ${formatMoney(due)}` : "";
    }
    updateReview(summary);
  }

  function syncSale(focusHint) {
    const summary = getSummary();
    syncHiddenInputs(summary);
    renderProducts(focusHint);
    updateStep1Footer(summary);
    updateStep2Summary(summary);
    updatePaymentFields(summary);
    updateCustomerUI();
  }

  function setStep(step) {
    const nextStep = Math.min(3, Math.max(1, step));
    state.step = nextStep;

    panels.forEach((panel) => {
      panel.hidden = Number(panel.dataset.salePanel) !== nextStep;
    });
    footerBlocks.forEach((block) => {
      block.hidden = Number(block.dataset.saleFooter) !== nextStep;
    });
    stepButtons.forEach((btn) => {
      const index = Number(btn.dataset.saleStep);
      btn.dataset.state = index < nextStep ? "done" : index === nextStep ? "active" : "upcoming";
      btn.disabled = index >= nextStep;
      if (index === nextStep) btn.setAttribute("aria-current", "step");
      else btn.removeAttribute("aria-current");
    });
    if (backBtn) backBtn.setAttribute("aria-label", nextStep === 1 ? "Close new sale" : "Back to previous step");

    if (nextStep === 1) {
      renderProducts();
      updateStep1Footer(getSummary());
    } else if (nextStep === 2) {
      const summary = getSummary();
      updateStep2Summary(summary);
      updatePaymentFields(summary);
      updateCustomerUI();
    } else {
      const summary = getSummary();
      updateReview(summary);
      updateCustomerUI();
    }

    const body = form.querySelector(".sale-wizard-body");
    if (body) body.scrollTop = 0;
  }

  function resetWizard(presetSku) {
    form.reset();
    state.step = 1;
    state.selected = new Map();
    state.category = "all";
    state.query = "";
    state.customer = customers.find((customer) => customer.id === defaultCustomerId) || customers[0] || null;
    state.customerQuery = "";
    state.addingCustomer = false;
    state.paymentMethod = "Transfer";
    state.paymentStatus = "paid";

    if (productSearch) productSearch.value = "";
    if (customerSearch) customerSearch.value = "";
    if (newNameInput) {
      newNameInput.value = "";
      newNameInput.setCustomValidity("");
    }
    if (newPhoneInput) newPhoneInput.value = "";
    if (amountPaidInput) amountPaidInput.value = "";
    if (saleActionInput) saleActionInput.value = "record";

    methodRadios.forEach((radio) => {
      radio.checked = radio.value === "Transfer";
    });
    statusRadios.forEach((radio) => {
      radio.checked = radio.value === "paid";
    });

    if (presetSku) {
      const product = SALE_CATALOG.find((item) => item.sku === presetSku);
      if (product && getMaxQty(product) > 0) state.selected.set(presetSku, 1);
    }

    renderChips();
    syncSale();
    setStep(1);
  }

  productList.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-sale-action]");
    const card = btn?.closest(".sale-product-card");
    if (!btn || !card) return;
    const sku = card.dataset.sku;
    const action = btn.dataset.saleAction;
    const product = SALE_CATALOG.find((item) => item.sku === sku);
    if (!product) return;

    if (action === "add" || action === "inc") {
      const nextQty = getQty(sku) + 1;
      if (nextQty <= getMaxQty(product)) state.selected.set(sku, nextQty);
    } else if (action === "dec") {
      const nextQty = getQty(sku) - 1;
      if (nextQty <= 0) state.selected.delete(sku);
      else state.selected.set(sku, nextQty);
    }

    const nextAction = action === "dec" && getQty(sku) === 0 ? "add" : action === "add" ? "inc" : action;
    syncSale({ sku, action: nextAction });
  });

  chipsEl?.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-sale-category]");
    if (!chip) return;
    state.category = chip.dataset.saleCategory || "all";
    renderChips();
    renderProducts();
  });

  productSearch?.addEventListener("input", () => {
    state.query = productSearch.value;
    renderProducts();
  });

  micBtn?.addEventListener("click", () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      productSearch?.focus();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (!transcript) return;
      if (productSearch) productSearch.value = transcript;
      state.query = transcript;
      renderProducts();
    };
    recognition.onerror = () => productSearch?.focus();
    try {
      recognition.start();
    } catch {
      productSearch?.focus();
    }
  });

  customerSearch?.addEventListener("input", () => {
    state.customerQuery = customerSearch.value;
    updateCustomerUI();
  });

  customerListEl?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-customer-id]");
    if (!btn) return;
    const customer = customers.find((item) => item.id === btn.dataset.customerId);
    if (!customer) return;
    state.customer = customer;
    state.customerQuery = "";
    state.addingCustomer = false;
    if (customerSearch) customerSearch.value = "";
    updateCustomerUI();
  });

  changeCustomerBtn?.addEventListener("click", () => {
    state.customer = null;
    state.customerQuery = "";
    if (customerSearch) {
      customerSearch.value = "";
      customerSearch.focus();
    }
    updateCustomerUI();
  });

  addCustomerBtn?.addEventListener("click", () => {
    state.addingCustomer = !state.addingCustomer;
    updateCustomerUI();
    if (state.addingCustomer) newNameInput?.focus();
  });

  cancelCustomerBtn?.addEventListener("click", () => {
    state.addingCustomer = false;
    if (newNameInput) {
      newNameInput.value = "";
      newNameInput.setCustomValidity("");
    }
    if (newPhoneInput) newPhoneInput.value = "";
    updateCustomerUI();
  });

  saveCustomerBtn?.addEventListener("click", () => {
    const name = newNameInput?.value.trim() || "";
    if (!name) {
      if (newNameInput) {
        newNameInput.setCustomValidity("Please enter a customer name.");
        newNameInput.reportValidity();
        newNameInput.addEventListener("input", () => newNameInput.setCustomValidity(""), { once: true });
        newNameInput.focus();
      }
      return;
    }
    const phone = newPhoneInput?.value.trim() || "";
    const customer = { id: `new-${Date.now()}`, name, phone, balance: 0, tier: "New Customer" };
    customers = [...customers, customer];
    state.customer = customer;
    state.customerQuery = "";
    state.addingCustomer = false;
    if (customerSearch) customerSearch.value = "";
    if (newNameInput) newNameInput.value = "";
    if (newPhoneInput) newPhoneInput.value = "";
    updateCustomerUI();
  });

  methodRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      const previous = state.paymentMethod;
      state.paymentMethod = radio.value;
      if (state.paymentMethod === "Invoice") {
        setPaymentStatus("debt");
      } else if (previous === "Invoice" && state.paymentStatus === "debt") {
        setPaymentStatus("paid");
      }
      updatePaymentFields(getSummary());
    });
  });

  statusRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      state.paymentStatus = radio.value;
      if (state.paymentStatus === "paid" && state.paymentMethod === "Invoice") {
        setPaymentMethod("Transfer");
      }
      updatePaymentFields(getSummary());
    });
  });

  amountPaidInput?.addEventListener("input", () => {
    updatePaymentFields(getSummary());
  });

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      resetWizard(btn.dataset.sku);
      dialog.showModal();
    });
  });

  backBtn?.addEventListener("click", () => {
    if (state.step > 1) setStep(state.step - 1);
    else dialog.close();
  });

  stepButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.saleStep);
      if (target < state.step) setStep(target);
    });
  });

  nextButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.saleNext);
      if (target === 2 && getSummary().items.length === 0) return;
      if (target === 3 && !state.customer) return;
      setStep(target);
    });
  });

  notificationsBtn?.addEventListener("click", () => {
    dialog.close();
    try {
      notificationsPopover?.showPopover?.();
    } catch {
      // Ignore popover errors
    }
  });

  draftBtn?.addEventListener("click", () => {
    const summary = getSummary();
    if (!summary.items.length || !state.customer) return;
    if (saleActionInput) saleActionInput.value = "draft";
    form.requestSubmit();
  });

  submitBtn?.addEventListener("click", () => {
    if (saleActionInput) saleActionInput.value = "record";
  });

  form.addEventListener("submit", (event) => {
    // Prevent page reload on static demo; remove when wired to record-sale.php
    event.preventDefault();

    const summary = getSummary();
    if (!summary.items.length || !state.customer) return;

    const isDraft = saleActionInput?.value === "draft";
    const methodValue = state.paymentMethod || "Transfer";
    const paidAmount = isDraft ? 0 : getPaidAmount(summary);
    const owed = Math.max(0, summary.total - paidAmount);
    const fullyPaid = !isDraft && owed <= 0 && state.paymentStatus === "paid";
    const statusText = isDraft
      ? "Draft Invoice"
      : state.paymentStatus === "paid"
        ? `Paid (${methodValue})`
        : state.paymentStatus === "part"
          ? `Part Paid • ${methodValue}`
          : "Pending (AR)";
    const customer = state.customer.name || "Walk-in Customer";
    const phone = state.customer.phone || "";
    const invNumber = `#INV-${invoiceSeq++}`;
    const items = summary.items.map(({ name, qty, subtotal }) => ({ name, qty, subtotal }));
    const formatted = summary.formatted;
    const itemsSummary = summary.itemsSummary;
    const waUrl = buildWhatsAppUrl(phone, customer, invNumber, statusText, items, formatted, !fullyPaid);

    cashBalance += paidAmount;
    arBalance += owed;
    monthlyRevenue += summary.total;

    if (balanceEl && submetricsEl && !salesList) {
      const rawBalance = formatMoney(cashBalance);
      const rawSub = `AR ${formatMoney(arBalance).replace(/\.00$/, "")} • AP ${formatMoney(apBalance).replace(/\.00$/, "")}`;
      balanceEl.dataset.raw = rawBalance;
      submetricsEl.dataset.raw = rawSub;
      const isHidden = balanceToggleBtn?.getAttribute("aria-pressed") === "true";
      if (!isHidden) {
        balanceEl.textContent = rawBalance;
        submetricsEl.textContent = rawSub;
      }
    }

    if (targetText && targetProgress) {
      const pct = Math.min(100, Math.round((monthlyRevenue / monthlyGoal) * 100));
      targetText.textContent = `${formatMoney(monthlyRevenue).replace(/\.00$/, "")} of $50,000 (${pct}%)`;
      targetProgress.value = pct;
      targetProgress.textContent = `${pct}%`;
    }

    if (activityList) {
      const li = document.createElement("li");
      li.className = "activity-item";

      const left = document.createElement("div");
      left.className = "activity-left";

      const icon = document.createElement("span");
      icon.className = "activity-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = "✓";

      const info = document.createElement("div");
      info.className = "activity-info";

      const title = document.createElement("p");
      title.className = "activity-title";
      title.textContent = `${invNumber} • ${customer} (${itemsSummary})`;

      const date = document.createElement("p");
      date.className = "activity-date";
      const activityStatus = isDraft
        ? "Draft invoice"
        : state.paymentStatus === "paid"
          ? `Paid (${methodValue})`
          : state.paymentStatus === "part"
            ? `Part paid (${methodValue})`
            : "Invoiced (AR)";
      date.textContent = `${activityStatus} • Just now`;

      info.append(title, date);
      left.append(icon, info);

      const amount = document.createElement("span");
      amount.className = "activity-amount";
      if (paidAmount > 0) amount.dataset.type = "credit";
      amount.textContent = paidAmount > 0 ? `+${formatMoney(paidAmount)}` : formatted;

      li.append(left, amount);
      activityList.prepend(li);
    }

    if (salesList) {
      const card = document.createElement("article");
      card.className = "sale-record-card";
      card.dataset.category = fullyPaid ? "paid" : "pending";
      card.dataset.saleCard = "";
      card.dataset.inv = invNumber;
      card.dataset.date = "Just now";
      card.dataset.customer = customer;
      card.dataset.phone = phone;
      card.dataset.total = formatted;
      card.dataset.paid = formatMoney(paidAmount);
      card.dataset.items = JSON.stringify(items);

      const top = document.createElement("div");
      top.className = "sale-record-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      badge.dataset.tone = fullyPaid ? "service" : "warning";
      badge.dataset.saleBadge = "";
      badge.textContent = statusText;
      const sku = document.createElement("span");
      sku.className = "item-sku";
      sku.textContent = `${invNumber} • Just now`;
      top.append(badge, sku);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = customer;
      const detail = document.createElement("p");
      detail.className = "item-detail";
      detail.textContent = itemsSummary;
      meta.append(title, detail);

      const actions = document.createElement("div");
      actions.className = "sale-record-actions";
      const price = document.createElement("span");
      price.className = "item-price";
      price.textContent = formatted;
      const btnGroup = document.createElement("div");
      btnGroup.className = "sale-btn-group";

      const receiptBtn = document.createElement("button");
      receiptBtn.type = "button";
      receiptBtn.className = "item-action-btn";
      receiptBtn.dataset.viewReceipt = "";
      receiptBtn.textContent = "Receipt";
      btnGroup.append(receiptBtn);

      if (!fullyPaid) {
        const markBtn = document.createElement("button");
        markBtn.type = "button";
        markBtn.className = "item-action-btn";
        markBtn.dataset.markPaid = "";
        markBtn.textContent = "Mark Paid";
        btnGroup.append(markBtn);
      }

      const waLink = document.createElement("a");
      waLink.className = "whatsapp-btn";
      waLink.href = waUrl;
      waLink.target = "_blank";
      waLink.rel = "noopener";
      waLink.textContent = "Send on WhatsApp";
      btnGroup.append(waLink);

      actions.append(price, btnGroup);
      card.append(top, meta, actions);
      salesList.prepend(card);
      document.dispatchEvent(new CustomEvent("pb:sales-updated"));
    }

    if (statusToast) {
      statusToast.replaceChildren();
      const wrap = document.createElement("div");
      wrap.className = "status-toast-inner";
      const msgSpan = document.createElement("span");
      msgSpan.textContent = `${isDraft ? "Saved draft" : "Recorded"} ${invNumber} for ${customer} — ${formatted} (${itemsSummary}).`;
      const waToastLink = document.createElement("a");
      waToastLink.className = "whatsapp-btn";
      waToastLink.href = waUrl;
      waToastLink.target = "_blank";
      waToastLink.rel = "noopener";
      waToastLink.textContent = "Send on WhatsApp";
      wrap.append(msgSpan, waToastLink);
      statusToast.append(wrap);
      statusToast.hidden = false;
    }

    resetWizard();
    dialog.close();
  });
}

function initInventoryPage() {
  const grid = document.getElementById("catalog-grid");
  const statLow = document.getElementById("stat-low-stock");
  const statOut = document.getElementById("stat-out-stock");
  const statServices = document.getElementById("stat-services");
  const availText = document.getElementById("availability-text");
  const availProgress = document.getElementById("availability-progress");
  const visibleLabel = document.getElementById("visible-count-label");
  const quickFilters = document.querySelectorAll("[data-quick-filter]");
  const filterBtns = document.querySelectorAll(".filter-pill[data-category]");
  const toast = document.getElementById("inventory-status-toast");
  const pagination = document.getElementById("inventory-pagination");
  const searchInput = document.getElementById("catalog-search");

  const addDialog = document.getElementById("add-item-dialog");
  const addForm = document.getElementById("add-item-form");
  const openAddBtn = document.getElementById("open-add-item-btn");
  const closeAddBtn = document.getElementById("close-add-item");
  const cancelAddBtn = document.getElementById("cancel-add-item");
  const stockQtyField = document.getElementById("stock-qty-field");
  const costPriceField = document.getElementById("cost-price-field");
  const categoryField = document.getElementById("item-category");
  const pageSize = 4;
  let currentPage = 1;

  if (!grid || !statLow) return;

  function refreshInventoryStats() {
    const cards = Array.from(grid.querySelectorAll(".item-card"));
    let low = 0;
    let out = 0;
    let services = 0;

    cards.forEach((card) => {
      const cats = (card.dataset.category || "").split(/\s+/);
      if (cats.includes("low-stock")) low += 1;
      if (cats.includes("out-of-stock")) out += 1;
      if (cats.includes("service")) services += 1;
    });

    const total = cards.length;
    const available = total - out;
    const pct = total ? Math.round((available / total) * 100) : 0;

    statLow.textContent = String(low);
    if (statOut) statOut.textContent = String(out);
    if (statServices) statServices.textContent = String(services);
    if (availText) availText.textContent = `${available} of ${total} items available (${pct}%)`;
    if (availProgress) {
      availProgress.value = pct;
      availProgress.textContent = `${pct}%`;
    }
    if (visibleLabel) visibleLabel.textContent = `${total} items`;
  }

  function renderPagination() {
    const cards = Array.from(grid.querySelectorAll(".item-card"));
    const matchingCards = cards.filter((card) => card.dataset.filterMatch !== "false");
    const pageCount = Math.max(1, Math.ceil(matchingCards.length / pageSize));
    currentPage = Math.min(currentPage, pageCount);

    const firstItem = (currentPage - 1) * pageSize;
    const visibleCards = new Set(matchingCards.slice(firstItem, firstItem + pageSize));
    cards.forEach((card) => {
      card.hidden = !visibleCards.has(card);
    });

    if (visibleLabel) {
      visibleLabel.textContent = matchingCards.length === cards.length
        ? `${cards.length} items`
        : `${matchingCards.length} of ${cards.length} items`;
    }
    if (!pagination) return;

    pagination.replaceChildren();
    pagination.hidden = pageCount <= 1;
    if (pagination.hidden) return;

    const addPageButton = (label, page, accessibleLabel, disabled, current) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pagination-btn";
      button.textContent = label;
      button.setAttribute("aria-label", accessibleLabel);
      button.disabled = disabled;
      if (current) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => {
        currentPage = page;
        renderPagination();
        pagination.querySelector(`[aria-label="Page ${page}"]`)?.focus();
      });
      pagination.append(button);
    };

    addPageButton("Previous", currentPage - 1, "Previous page", currentPage === 1, false);
    for (let page = 1; page <= pageCount; page += 1) {
      addPageButton(String(page), page, `Page ${page}`, false, page === currentPage);
    }
    addPageButton("Next", currentPage + 1, "Next page", currentPage === pageCount, false);
  }

  function ensureDeleteButton(card) {
    if (card.querySelector("[data-delete-item]")) return;
    const top = card.querySelector(".item-card-top");
    if (!top) return;

    const name = card.querySelector(".item-title")?.textContent.trim() || "item";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "item-delete-btn";
    button.dataset.deleteItem = "";
    button.textContent = "Delete";
    button.setAttribute("aria-label", `Delete ${name}`);
    top.append(button);
  }

  function bindStepper(card) {
    const countEl = card.querySelector("[data-stock-count]");
    const badgeEl = card.querySelector("[data-stock-badge]");
    const decBtn = card.querySelector('[data-step="-1"]');
    const reorderAt = Number(card.dataset.reorder || 10);

    card.querySelectorAll(".stepper-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!countEl || !badgeEl) return;
        const delta = Number(btn.dataset.step || 0);
        const nextQty = Math.max(0, Number(countEl.textContent || 0) + delta);
        countEl.textContent = String(nextQty);
        if (decBtn) decBtn.disabled = nextQty === 0;

        if (nextQty === 0) {
          card.dataset.category = "product out-of-stock";
          badgeEl.dataset.tone = "danger";
          badgeEl.textContent = "Out of Stock";
        } else if (nextQty <= reorderAt) {
          card.dataset.category = "product low-stock";
          badgeEl.dataset.tone = "warning";
          badgeEl.textContent = "Low Stock";
        } else {
          card.dataset.category = "product";
          delete badgeEl.dataset.tone;
          badgeEl.textContent = "In Stock";
        }
        refreshInventoryStats();
        document.dispatchEvent(new CustomEvent("catalog:itemupdate"));
      });
    });
  }

  grid.querySelectorAll(".item-card").forEach(ensureDeleteButton);
  grid.querySelectorAll(".item-card[data-stock-item]").forEach(bindStepper);
  document.addEventListener("catalog:filterchange", () => {
    currentPage = 1;
    renderPagination();
  });
  grid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-delete-item]");
    const card = button?.closest(".item-card");
    if (!button || !card || !grid.contains(card)) return;

    const name = card.querySelector(".item-title")?.textContent.trim() || "this item";
    if (!window.confirm(`Delete "${name}" from inventory?`)) return;

    card.remove();
    refreshInventoryStats();
    renderPagination();
    if (toast) {
      toast.textContent = `Deleted ${name} from inventory.`;
      toast.hidden = false;
    }
  });

  quickFilters.forEach((tile) => {
    tile.addEventListener("click", () => {
      const targetCat = tile.dataset.quickFilter;
      const matchingPill = Array.from(filterBtns).find((b) => b.dataset.category === targetCat);
      matchingPill?.click();
    });
  });

  if (addDialog && addForm && openAddBtn) {
    const openAddDialog = (type) => {
      if (type) {
        const radio = addForm.querySelector(`input[name="item_type"][value="${type}"]`);
        if (radio) {
          radio.checked = true;
          radio.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      addDialog.showModal();
      document.getElementById("item-name")?.focus();
    };

    openAddBtn.addEventListener("click", () => openAddDialog());

    document.querySelectorAll("[data-open-add-item]").forEach((tile) => {
      tile.addEventListener("click", () => openAddDialog(tile.dataset.openAddItem));
    });

    [closeAddBtn, cancelAddBtn].forEach((btn) => {
      btn?.addEventListener("click", () => addDialog.close());
    });

    addForm.querySelectorAll('input[name="item_type"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        const isService = radio.value === "service";
        const profile = loadBusinessProfile();
        const hideStock = isService || (profile && profile.trackStock === false);
        const skuField = document.getElementById("item-sku")?.closest(".form-field");
        const skuInput = document.getElementById("item-sku");
        if (stockQtyField) stockQtyField.hidden = hideStock;
        if (costPriceField) costPriceField.hidden = isService;
        if (skuField) skuField.hidden = isService;
        if (skuInput) skuInput.required = !isService;
      });
    });

    addForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!addForm.reportValidity()) return;

      const type = addForm.querySelector('input[name="item_type"]:checked')?.value || "product";
      const name = document.getElementById("item-name")?.value.trim() || "New Item";
      const rawSku = document.getElementById("item-sku")?.value.trim();
      const sku = rawSku || (type === "service" ? "SVC-NEW" : "SKU-NEW");
      const category = categoryField?.value || "general";
      const categoryLabel = categoryField?.selectedOptions[0]?.textContent.trim() || "General";
      const sellPrice = Number(document.getElementById("item-sell-price")?.value || 0);
      const costPrice = Number(document.getElementById("item-cost-price")?.value || 0);
      const stockQty = Math.max(0, parseInt(document.getElementById("item-stock-qty")?.value || "0", 10));

      const card = document.createElement("article");
      card.className = "item-card";
      card.dataset.itemCategory = category;

      const top = document.createElement("div");
      top.className = "item-card-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      const skuEl = document.createElement("span");
      skuEl.className = "item-sku";
      skuEl.textContent = sku;

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = name;
      const categoryEl = document.createElement("span");
      categoryEl.className = "item-category-label";
      categoryEl.textContent = categoryLabel;

      const footer = document.createElement("div");
      footer.className = "item-footer";
      const priceEl = document.createElement("span");
      priceEl.className = "item-price";
      priceEl.textContent = formatMoney(sellPrice);

      if (type === "service") {
        card.dataset.category = "service";
        badge.dataset.tone = "service";
        badge.textContent = "Service";
        const detail = document.createElement("p");
        detail.className = "item-detail";
        detail.textContent = "Service rate • No stock tracking";
        meta.append(title, categoryEl, detail);

        const activeTag = document.createElement("span");
        activeTag.className = "item-sku";
        activeTag.textContent = "Active";
        footer.append(priceEl, activeTag);
      } else {
        card.dataset.stockItem = "";
        card.dataset.reorder = "10";
        badge.dataset.stockBadge = "";
        if (stockQty === 0) {
          card.dataset.category = "product out-of-stock";
          badge.dataset.tone = "danger";
          badge.textContent = "Out of Stock";
        } else if (stockQty <= 10) {
          card.dataset.category = "product low-stock";
          badge.dataset.tone = "warning";
          badge.textContent = "Low Stock";
        } else {
          card.dataset.category = "product";
          badge.textContent = "In Stock";
        }

        const pricing = document.createElement("div");
        pricing.className = "inventory-pricing";
        const costSpan = document.createElement("span");
        costSpan.textContent = `Cost: ${formatMoney(costPrice).replace(/\.00$/, "")}`;
        const marginPct = sellPrice > 0 ? Math.round(((sellPrice - costPrice) / sellPrice) * 100) : 0;
        const marginSpan = document.createElement("span");
        marginSpan.className = "inventory-margin";
        marginSpan.textContent = `${marginPct}% margin`;
        pricing.append(costSpan, marginSpan);
        meta.append(title, categoryEl, pricing);

        const stepper = document.createElement("div");
        stepper.className = "stock-stepper";
        const dec = document.createElement("button");
        dec.type = "button";
        dec.className = "stepper-btn";
        dec.dataset.step = "-1";
        dec.textContent = "-";
        dec.disabled = stockQty === 0;
        const count = document.createElement("span");
        count.className = "stepper-count";
        count.dataset.stockCount = "";
        count.textContent = String(stockQty);
        const inc = document.createElement("button");
        inc.type = "button";
        inc.className = "stepper-btn";
        inc.dataset.step = "1";
        inc.textContent = "+";
        stepper.append(dec, count, inc);
        footer.append(priceEl, stepper);
      }

      top.append(badge, skuEl);
      card.append(top, meta, footer);
      ensureDeleteButton(card);
      grid.prepend(card);
      if (type === "product") bindStepper(card);

      const allItemsBtn = Array.from(filterBtns).find((btn) => btn.dataset.category === "all");
      if (searchInput && searchInput.value) {
        searchInput.value = "";
        searchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      allItemsBtn?.click();
      currentPage = 1;
      refreshInventoryStats();
      renderPagination();
      if (toast) {
        toast.textContent = `Added ${type}: ${name} (${sku}) at ${formatMoney(sellPrice)}.`;
        toast.hidden = false;
      }

      addForm.reset();
      if (stockQtyField) stockQtyField.hidden = false;
      if (costPriceField) costPriceField.hidden = false;
      addDialog.close();
    });
  }

  renderPagination();
}

function initSalesPage() {
  const salesList = document.getElementById("sales-list");
  if (!salesList) return;

  const statPaid = document.getElementById("stat-paid");
  const statPending = document.getElementById("stat-pending");
  const statOverdue = document.getElementById("stat-overdue");
  const countLabel = document.getElementById("sales-count-label");

  function refreshSalesStats() {
    const cards = Array.from(salesList.querySelectorAll("[data-sale-card]"));
    let paid = 0;
    let pending = 0;
    let overdue = 0;
    cards.forEach((c) => {
      const cat = c.dataset.category || "";
      if (cat === "paid") paid += 1;
      else if (cat === "pending") pending += 1;
      else if (cat === "overdue") overdue += 1;
    });
    if (statPaid) statPaid.textContent = String(paid);
    if (statPending) statPending.textContent = String(pending);
    if (statOverdue) statOverdue.textContent = String(overdue);
    if (countLabel) countLabel.textContent = `${cards.length} records`;
  }

  function markCardPaid(card) {
    const badge = card?.querySelector("[data-sale-badge]");
    if (!card || !badge) return;
    card.dataset.category = "paid";
    card.dataset.paid = card.dataset.total || card.dataset.paid || "$0.00";
    badge.dataset.tone = "service";
    badge.textContent = "Paid • Marked";
    card.querySelector("[data-mark-paid]")?.remove();
    refreshSalesStats();
  }

  const receiptDialog = document.getElementById("receipt-dialog");
  const closeReceiptBtn = document.getElementById("close-receipt-dialog");
  const receiptBackBtn = document.getElementById("receipt-back-btn");
  const copyReceiptBtn = document.getElementById("copy-receipt-btn");
  const printReceiptBtn = document.getElementById("print-receipt-btn");
  const receiptWaLink = document.getElementById("receipt-whatsapp-link");
  const receiptRemindLink = document.getElementById("receipt-remind-link");
  const receiptMarkPaidBtn = document.getElementById("receipt-mark-paid-btn");

  let activeReceiptText = "";
  let activeReceiptCard = null;

  const setReceiptText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  [closeReceiptBtn, receiptBackBtn].forEach((btn) => btn?.addEventListener("click", () => receiptDialog?.close()));
  printReceiptBtn?.addEventListener("click", () => window.print());

  copyReceiptBtn?.addEventListener("click", async () => {
    if (!activeReceiptText) return;
    try {
      await navigator.clipboard.writeText(activeReceiptText);
      const orig = copyReceiptBtn.textContent;
      copyReceiptBtn.textContent = "Copied!";
      setTimeout(() => {
        copyReceiptBtn.textContent = orig;
      }, 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  });

  receiptMarkPaidBtn?.addEventListener("click", () => {
    if (!activeReceiptCard) return;
    markCardPaid(activeReceiptCard);
    const badge = document.getElementById("receipt-status-badge");
    if (badge) {
      badge.textContent = "Paid • Marked";
      badge.dataset.tone = "service";
    }
    setReceiptText("receipt-paid", activeReceiptCard.dataset.total || "$0.00");
    setReceiptText("receipt-owed", "$0.00");
    setReceiptText("receipt-status-detail", "Paid • Marked");
    setReceiptText("receipt-customer-detail", `${activeReceiptCard.dataset.customer || "Customer"} (Paid Customer)`);
    receiptMarkPaidBtn.hidden = true;
    if (receiptRemindLink) receiptRemindLink.hidden = true;
  });

  salesList.addEventListener("click", (event) => {
    const card = event.target.closest("[data-sale-card]");
    if (!card) return;

    const markBtn = event.target.closest("[data-mark-paid]");
    if (markBtn) {
      markCardPaid(card);
      return;
    }

    const viewBtn = event.target.closest("[data-view-receipt]");
    const interactive = event.target.closest("a, button");
    if (interactive && !viewBtn) return;
    if (!receiptDialog) return;

    activeReceiptCard = card;

    const inv = card.dataset.inv || "#INV";
    const date = card.dataset.date || "Today";
    const customer = card.dataset.customer || "Customer";
    const phone = card.dataset.phone || "";
    const total = card.dataset.total || "$0.00";
    const badgeEl = card.querySelector("[data-sale-badge]");
    const statusText = badgeEl?.textContent || "Paid";

    let items = [];
    try {
      items = JSON.parse(card.dataset.items || "[]");
    } catch {
      items = [];
    }

    setReceiptText("receipt-inv", inv);
    setReceiptText("receipt-date", date);
    setReceiptText("receipt-customer", customer);
    setReceiptText("receipt-phone", phone || "—");
    setReceiptText("receipt-total", total);
    setReceiptText("receipt-topbar-date", date);

    const totalValue = Number(String(total).replace(/[^0-9.]/g, "")) || 0;
    const categoryPaid = card.dataset.category === "paid";
    const paidValue = card.dataset.paid !== undefined
      ? Number(String(card.dataset.paid).replace(/[^0-9.]/g, "")) || 0
      : categoryPaid ? totalValue : 0;
    const owedValue = Math.max(0, totalValue - paidValue);
    const hasBalance = owedValue > 0;

    setReceiptText("receipt-subtotal", formatMoney(totalValue));
    setReceiptText("receipt-paid", formatMoney(paidValue));
    setReceiptText("receipt-owed", formatMoney(owedValue));
    setReceiptText("receipt-customer-detail", `${customer} (${hasBalance ? "Credit Customer" : "Paid Customer"})`);
    setReceiptText("receipt-status-detail", statusText);
    const refDigits = inv.replace(/\D/g, "");
    setReceiptText("receipt-ref", `PND-2026-${refDigits || "0000"}`);

    const modalBadge = document.getElementById("receipt-status-badge");
    if (modalBadge) {
      modalBadge.textContent = statusText;
      modalBadge.dataset.tone = badgeEl?.dataset.tone || "service";
    }

    const linesContainer = document.getElementById("receipt-lines");
    if (linesContainer) {
      linesContainer.replaceChildren();
      items.forEach((item) => {
        const row = document.createElement("div");
        row.className = "receipt-line";
        const nameSpan = document.createElement("span");
        nameSpan.textContent = `${item.name} ×${item.qty}`;
        const priceSpan = document.createElement("span");
        priceSpan.className = "receipt-line-price";
        priceSpan.textContent = item.subtotal;
        row.append(nameSpan, priceSpan);
        linesContainer.append(row);
      });
    }

    activeReceiptText = formatWhatsAppReceipt(customer, inv, statusText, items, total, hasBalance);
    const waUrl = buildWhatsAppUrl(phone, customer, inv, statusText, items, total, hasBalance);
    if (receiptWaLink) receiptWaLink.href = waUrl;
    if (receiptRemindLink) {
      receiptRemindLink.hidden = !hasBalance;
      receiptRemindLink.href = waUrl;
    }
    if (receiptMarkPaidBtn) receiptMarkPaidBtn.hidden = !hasBalance;

    receiptDialog.showModal();
  });

  document.addEventListener("pb:sales-updated", refreshSalesStats);
}

function initReportsPage() {
  const periodBtns = document.querySelectorAll("[data-report-period]");
  const periodBadge = document.getElementById("report-period-badge");
  const balanceEl = document.getElementById("wallet-balance");
  const subEl = document.getElementById("wallet-submetrics");
  const balanceToggleBtn = document.getElementById("toggle-balance-btn");
  const marginPctEl = document.getElementById("report-margin-pct");
  const taxEstEl = document.getElementById("report-tax-est");
  const unpaidArEl = document.getElementById("report-unpaid-ar");
  const marginTextEl = document.getElementById("report-margin-text");
  const compositionBar = document.getElementById("report-composition-bar");
  const expenseSegment = document.getElementById("report-expense-segment");
  const profitSegment = document.getElementById("report-profit-segment");
  const revenueSegment = document.getElementById("report-revenue-segment");
  const expenseOperator = document.getElementById("report-expense-operator");
  const profitOperator = document.getElementById("report-profit-operator");
  const expenseAmount = document.getElementById("report-expense-amount");
  const profitAmount = document.getElementById("report-profit-amount");
  const revenueAmount = document.getElementById("report-revenue-amount");
  const expTotalLabel = document.getElementById("expense-total-label");
  const exportBtn = document.getElementById("export-report-btn");

  if (!periodBtns.length || !periodBadge) return;

  const DATA = {
    month: { label: "This Month", rev: 38978, exp: 12450, ar: 8420 },
    "last-month": { label: "Last Month", rev: 34200, exp: 11100, ar: 2100 },
    q4: { label: "Q4 2026", rev: 108450, exp: 34800, ar: 10520 },
    ytd: { label: "Year to Date", rev: 412900, exp: 138400, ar: 12900 },
  };

  let activeKey = "month";

  function renderPeriod(key) {
    activeKey = key;
    const d = DATA[key] || DATA.month;
    const profit = d.rev - d.exp;
    const margin = Math.round((profit / d.rev) * 100);
    const tax = Math.round(profit * 0.15);

    periodBadge.textContent = `Profit & Loss • ${d.label}`;
    const rawBal = formatMoney(profit);
    const rawSub = `Rev ${formatMoney(d.rev).replace(/\.00$/, "")} • Exp ${formatMoney(d.exp).replace(/\.00$/, "")}`;

    if (balanceEl && subEl) {
      balanceEl.dataset.raw = rawBal;
      subEl.dataset.raw = rawSub;
      const isHidden = balanceToggleBtn?.getAttribute("aria-pressed") === "true";
      if (!isHidden) {
        balanceEl.textContent = rawBal;
        subEl.textContent = rawSub;
      }
    }

    if (marginPctEl) marginPctEl.textContent = `${margin}%`;
    if (taxEstEl) taxEstEl.textContent = formatMoney(tax).replace(/\.00$/, "");
    if (unpaidArEl) unpaidArEl.textContent = formatMoney(d.ar).replace(/\.00$/, "");
    if (marginTextEl) marginTextEl.textContent = `${margin}% net profit retained`;
    const compositionTotal = d.exp + profit + d.rev || 1;
    const expenseShare = (d.exp / compositionTotal) * 100;
    const profitShare = (profit / compositionTotal) * 100;
    const revenueShare = (d.rev / compositionTotal) * 100;
    expenseSegment?.style.setProperty("--segment-pct", `${expenseShare}%`);
    profitSegment?.style.setProperty("--segment-pct", `${profitShare}%`);
    revenueSegment?.style.setProperty("--segment-pct", `${revenueShare}%`);
    expenseOperator?.style.setProperty("--operator-position", `${expenseShare}%`);
    profitOperator?.style.setProperty("--operator-position", `${expenseShare + profitShare}%`);

    const expenseText = formatMoney(d.exp).replace(/\.00$/, "");
    const profitText = formatMoney(profit).replace(/\.00$/, "");
    const revenueText = formatMoney(d.rev).replace(/\.00$/, "");
    if (expenseAmount) expenseAmount.textContent = expenseText;
    if (profitAmount) profitAmount.textContent = profitText;
    if (revenueAmount) revenueAmount.textContent = revenueText;
    compositionBar?.setAttribute(
      "aria-label",
      `Expenses ${expenseText} plus net profit ${profitText} equals revenue ${revenueText}`,
    );
    if (expTotalLabel) expTotalLabel.textContent = `${formatMoney(d.exp).replace(/\.00$/, "")} total`;
  }

  periodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.reportPeriod || "month";
      periodBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      renderPeriod(key);
    });
  });

  exportBtn?.addEventListener("click", () => {
    const d = DATA[activeKey] || DATA.month;
    const profit = d.rev - d.exp;
    const csv = `Period,Revenue,Expenses,Net Profit,Unpaid AR\n"${d.label}",${d.rev},${d.exp},${profit},${d.ar}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pandora-books-report-${activeKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  renderPeriod(activeKey);
}

function initAdminPage() {
  const vendorsList = document.getElementById("vendors-list");
  if (!vendorsList) return;

  const statActive = document.getElementById("admin-stat-active");
  const statPending = document.getElementById("admin-stat-pending");
  const statSuspended = document.getElementById("admin-stat-suspended");
  const kycText = document.getElementById("admin-kyc-text");
  const kycProgress = document.getElementById("admin-kyc-progress");
  const toast = document.getElementById("admin-status-toast");

  function refreshVendorStats() {
    const cards = Array.from(vendorsList.querySelectorAll("[data-vendor-card]"));
    let active = 0;
    let pending = 0;
    let suspended = 0;

    cards.forEach((c) => {
      const cat = c.dataset.category || "";
      if (cat === "active") active += 1;
      else if (cat === "pending") pending += 1;
      else if (cat === "suspended") suspended += 1;
    });

    if (statActive) statActive.textContent = String(active);
    if (statPending) statPending.textContent = String(pending);
    if (statSuspended) statSuspended.textContent = String(suspended);

    const total = cards.length;
    const pct = total ? Math.round((active / total) * 100) : 100;
    if (kycText) kycText.textContent = `${active} of ${total} stores active (${pct}%)`;
    if (kycProgress) {
      kycProgress.value = pct;
      kycProgress.textContent = `${pct}%`;
    }
  }

  const detailDialog = document.getElementById("vendor-detail-dialog");
  const closeDetailBtn = document.getElementById("close-vendor-detail");
  closeDetailBtn?.addEventListener("click", () => detailDialog?.close());

  vendorsList.addEventListener("click", (event) => {
    const viewBtn = event.target.closest("[data-view-vendor]");
    if (viewBtn && detailDialog) {
      const card = viewBtn.closest("[data-vendor-card]");
      if (!card) return;
      const badgeEl = card.querySelector("[data-vendor-badge]");
      const phone = card.dataset.vendorPhone || "";
      const digits = phone.replace(/\D/g, "");

      document.getElementById("vd-name").textContent = card.dataset.vendorName || "Vendor";
      document.getElementById("vd-id").textContent = `ID: ${card.dataset.vendorId || ""}`;
      document.getElementById("vd-owner").textContent = card.dataset.vendorOwner || "";
      document.getElementById("vd-phone").textContent = phone || "—";
      document.getElementById("vd-joined").textContent = card.dataset.vendorJoined || "";
      document.getElementById("vd-items").textContent = card.dataset.vendorItems || "0 items";
      document.getElementById("vd-gmv").textContent = card.dataset.vendorGmv || "$0.00";
      document.getElementById("vd-wallet").textContent = card.dataset.vendorWallet || "$0.00";
      document.getElementById("vd-payout").textContent = card.dataset.vendorPayout || "$0.00";

      const modalBadge = document.getElementById("vd-status-badge");
      if (modalBadge && badgeEl) {
        modalBadge.textContent = badgeEl.textContent;
        modalBadge.dataset.tone = badgeEl.dataset.tone || "service";
      }

      const waLink = document.getElementById("vd-whatsapp-link");
      if (waLink) {
        waLink.href = digits ? `https://wa.me/${digits}` : "https://wa.me/";
      }

      detailDialog.showModal();
      return;
    }

    const btn = event.target.closest("[data-toggle-vendor]");
    if (!btn) return;
    const action = btn.dataset.toggleVendor;
    const card = btn.closest("[data-vendor-card]");
    const badge = card?.querySelector("[data-vendor-badge]");
    const btnGroup = card?.querySelector(".sale-btn-group");
    const storeName = card?.querySelector(".item-title")?.textContent || "Vendor";
    if (!card || !badge || !btnGroup) return;

    if (action === "approve") {
      card.dataset.category = "active";
      badge.dataset.tone = "service";
      badge.textContent = "Active";
      btnGroup.replaceChildren();
      const detailsBtn = document.createElement("button");
      detailsBtn.type = "button";
      detailsBtn.className = "item-action-btn";
      detailsBtn.dataset.viewVendor = "";
      detailsBtn.textContent = "Details";
      const suspendBtn = document.createElement("button");
      suspendBtn.type = "button";
      suspendBtn.className = "item-action-btn";
      suspendBtn.dataset.toggleVendor = "suspend";
      suspendBtn.textContent = "Suspend";
      btnGroup.append(detailsBtn, suspendBtn);
      if (toast) {
        toast.textContent = `${storeName} is now Active.`;
        toast.hidden = false;
      }
    } else if (action === "suspend") {
      card.dataset.category = "suspended";
      badge.dataset.tone = "danger";
      badge.textContent = "Suspended";
      btnGroup.replaceChildren();
      const detailsBtn = document.createElement("button");
      detailsBtn.type = "button";
      detailsBtn.className = "item-action-btn";
      detailsBtn.dataset.viewVendor = "";
      detailsBtn.textContent = "Details";
      const reactivateBtn = document.createElement("button");
      reactivateBtn.type = "button";
      reactivateBtn.className = "item-action-btn";
      reactivateBtn.dataset.toggleVendor = "approve";
      reactivateBtn.textContent = "Reactivate";
      btnGroup.append(detailsBtn, reactivateBtn);
      if (toast) {
        toast.textContent = `${storeName} has been suspended.`;
        toast.hidden = false;
      }
    }

    refreshVendorStats();
  });
}

function initAdminFinancePage() {
  const withdrawalsList = document.getElementById("withdrawals-list");
  const ledgerList = document.getElementById("admin-ledger-list");
  const toast = document.getElementById("admin-finance-toast");
  const statPendingPayouts = document.getElementById("stat-pending-payouts");
  const payoutQueueLabel = document.getElementById("payout-queue-label");
  const statLedgerCount = document.getElementById("stat-ledger-count");

  const fundDialog = document.getElementById("admin-fund-dialog");
  const fundForm = document.getElementById("admin-fund-form");
  const openFundBtn = document.getElementById("open-fund-modal-btn");
  const closeFundBtn = document.getElementById("close-fund-dialog");
  const cancelFundBtn = document.getElementById("cancel-fund-dialog");
  const exportCsvBtn = document.getElementById("export-admin-csv");

  const feeForm = document.getElementById("platform-fee-form");
  const catToast = document.getElementById("admin-cat-toast");

  if (feeForm) {
    feeForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const feePct = document.getElementById("platform-fee-pct")?.value || "2.5";
      const minPayout = document.getElementById("min-payout-amt")?.value || "50.00";
      if (catToast) {
        catToast.textContent = `Saved platform rules: ${feePct}% transaction fee, $${minPayout} min withdrawal.`;
        catToast.hidden = false;
      }
    });
  }

  if (!withdrawalsList && !ledgerList) return;

  function prependLedgerEntry(category, titleText, amountText, isCredit) {
    if (!ledgerList) return;
    const li = document.createElement("li");
    li.className = "activity-item";
    li.dataset.category = category;
    li.dataset.ledgerRow = "";

    const left = document.createElement("div");
    left.className = "activity-left";
    const icon = document.createElement("span");
    icon.className = "activity-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = isCredit ? "+" : "-";
    const info = document.createElement("div");
    info.className = "activity-info";
    const title = document.createElement("p");
    title.className = "activity-title";
    title.textContent = titleText;
    const date = document.createElement("p");
    date.className = "activity-date";
    date.textContent = `TXN-${Math.floor(8850 + Math.random() * 900)} • Just now`;
    info.append(title, date);
    left.append(icon, info);

    const amt = document.createElement("span");
    amt.className = "activity-amount";
    if (isCredit) amt.dataset.type = "credit";
    amt.textContent = amountText;

    li.append(left, amt);
    ledgerList.prepend(li);
    if (statLedgerCount) statLedgerCount.textContent = String(ledgerList.querySelectorAll("[data-ledger-row]").length);
  }

  withdrawalsList?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-payout-action]");
    if (!btn) return;
    const action = btn.dataset.payoutAction;
    const card = btn.closest("[data-payout-card]");
    const badge = card?.querySelector("[data-payout-badge]");
    const btnGroup = card?.querySelector(".sale-btn-group");
    const vendor = card?.dataset.vendor || "Vendor";
    const amount = card?.dataset.amount || "$0.00";
    if (!card || !badge || !btnGroup) return;

    if (action === "approve") {
      badge.dataset.tone = "service";
      badge.textContent = "Approved • Paid";
      prependLedgerEntry("withdrawal", `Vendor Payout Approved • ${vendor}`, `-${amount}`, false);
      if (toast) {
        toast.textContent = `Approved ${amount} payout to ${vendor}.`;
        toast.hidden = false;
      }
    } else {
      badge.dataset.tone = "danger";
      badge.textContent = "Declined";
      if (toast) {
        toast.textContent = `Declined ${amount} payout request for ${vendor}.`;
        toast.hidden = false;
      }
    }

    btnGroup.remove();
    const remaining = withdrawalsList.querySelectorAll("[data-payout-action]").length > 0
      ? withdrawalsList.querySelectorAll('.sale-btn-group').length
      : 0;
    if (statPendingPayouts) statPendingPayouts.textContent = String(remaining);
    if (payoutQueueLabel) payoutQueueLabel.textContent = `${remaining} pending`;
  });

  if (fundDialog && fundForm && openFundBtn) {
    openFundBtn.addEventListener("click", () => {
      fundDialog.showModal();
      document.getElementById("fund-note")?.focus();
    });
    [closeFundBtn, cancelFundBtn].forEach((b) => {
      b?.addEventListener("click", () => fundDialog.close());
    });

    fundForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!fundForm.reportValidity()) return;

      const vendor = document.getElementById("fund-vendor")?.value || "Vendor";
      const type = fundForm.querySelector('input[name="adjust_type"]:checked')?.value || "credit";
      const note = document.getElementById("fund-note")?.value.trim() || "Wallet adjustment";
      const amount = Number(document.getElementById("fund-amount")?.value || 0);
      const isCredit = type === "credit";
      const formatted = formatMoney(amount);

      prependLedgerEntry("funding", `${isCredit ? "Admin Credit" : "Admin Debit"} (${note}) • ${vendor}`, `${isCredit ? "+" : "-"}${formatted}`, isCredit);

      if (toast) {
        toast.textContent = `Posted ${isCredit ? "+" : "-"}${formatted} (${note}) for ${vendor}.`;
        toast.hidden = false;
      }

      fundForm.reset();
      fundDialog.close();
    });
  }

  exportCsvBtn?.addEventListener("click", () => {
    const rows = Array.from(ledgerList?.querySelectorAll("[data-ledger-row]") || []);
    const lines = ["Description,Date,Amount"];
    rows.forEach((r) => {
      const t = r.querySelector(".activity-title")?.textContent || "";
      const d = r.querySelector(".activity-date")?.textContent || "";
      const a = r.querySelector(".activity-amount")?.textContent || "";
      lines.push(`"${t}","${d}","${a}"`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pandora-admin-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  });
}

function initExpensesPage() {
  const list = document.getElementById("expenses-list");
  if (!list) return;

  const statPaid = document.getElementById("exp-stat-paid");
  const statUnpaid = document.getElementById("exp-stat-unpaid");
  const statTotal = document.getElementById("exp-stat-total");
  const countLabel = document.getElementById("expenses-count-label");
  const toast = document.getElementById("expense-status-toast");

  const dialog = document.getElementById("log-expense-dialog");
  const form = document.getElementById("log-expense-form");
  const openBtn = document.getElementById("open-log-expense-btn");
  const closeBtn = document.getElementById("close-expense-dialog");
  const cancelBtn = document.getElementById("cancel-expense-dialog");

  function refreshStats() {
    const cards = Array.from(list.querySelectorAll("[data-expense-card]"));
    let paid = 0;
    let unpaid = 0;
    cards.forEach((c) => {
      const cats = (c.dataset.category || "").split(/\s+/);
      if (cats.includes("paid")) paid += 1;
      else if (cats.includes("unpaid")) unpaid += 1;
    });
    if (statPaid) statPaid.textContent = String(paid);
    if (statUnpaid) statUnpaid.textContent = String(unpaid);
    if (statTotal) statTotal.textContent = String(cards.length);
    if (countLabel) countLabel.textContent = `${cards.length} records`;
  }

  list.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-mark-bill-paid]");
    if (!btn) return;
    const card = btn.closest("[data-expense-card]");
    const badge = card?.querySelector("[data-exp-badge]");
    if (!card || !badge) return;

    card.dataset.category = card.dataset.category.replace("unpaid", "paid");
    badge.dataset.tone = "service";
    badge.textContent = "Paid • Settled";
    btn.replaceWith(Object.assign(document.createElement("span"), { className: "item-sku", textContent: "Settled" }));
    refreshStats();
  });

  if (dialog && form && openBtn) {
    openBtn.addEventListener("click", () => {
      dialog.showModal();
      document.getElementById("exp-payee")?.focus();
    });
    [closeBtn, cancelBtn].forEach((b) => b?.addEventListener("click", () => dialog.close()));

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const payee = document.getElementById("exp-payee")?.value.trim() || "Supplier";
      const cat = document.getElementById("exp-category")?.value || "operations";
      const amount = Number(document.getElementById("exp-amount")?.value || 0);
      const status = form.querySelector('input[name="exp_status"]:checked')?.value || "paid";
      const isPaid = status === "paid";

      const card = document.createElement("article");
      card.className = "sale-record-card";
      card.dataset.category = `${status} ${cat}`;
      card.dataset.expenseCard = "";

      const top = document.createElement("div");
      top.className = "sale-record-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      badge.dataset.tone = isPaid ? "service" : "warning";
      badge.dataset.expBadge = "";
      badge.textContent = isPaid ? "Paid • Now" : "Unpaid Bill (AP)";
      const sku = document.createElement("span");
      sku.className = "item-sku";
      sku.textContent = `#BILL-${Math.floor(420 + Math.random() * 500)} • Just now`;
      top.append(badge, sku);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = payee;
      const detail = document.createElement("p");
      detail.className = "item-detail";
      detail.textContent = `${cat === "inventory" ? "Inventory Restock" : "Operations"} • Logged manually`;
      meta.append(title, detail);

      const actions = document.createElement("div");
      actions.className = "sale-record-actions";
      const price = document.createElement("span");
      price.className = "item-price";
      price.textContent = formatMoney(amount);
      const grp = document.createElement("div");
      grp.className = "sale-btn-group";
      if (!isPaid) {
        const markBtn = document.createElement("button");
        markBtn.type = "button";
        markBtn.className = "item-action-btn";
        markBtn.dataset.markBillPaid = "";
        markBtn.textContent = "Mark Paid";
        grp.append(markBtn);
      } else {
        const s = document.createElement("span");
        s.className = "item-sku";
        s.textContent = "Settled";
        grp.append(s);
      }
      actions.append(price, grp);
      card.append(top, meta, actions);
      list.prepend(card);

      refreshStats();
      if (toast) {
        toast.textContent = `Logged expense: ${payee} (${formatMoney(amount)}).`;
        toast.hidden = false;
      }
      form.reset();
      dialog.close();
    });
  }
}

function initCustomersPage() {
  const list = document.getElementById("customers-list");
  if (!list) return;

  const dialog = document.getElementById("add-customer-dialog");
  const form = document.getElementById("add-customer-form");
  const openBtn = document.getElementById("open-add-customer-btn");
  const closeBtn = document.getElementById("close-customer-dialog");
  const cancelBtn = document.getElementById("cancel-customer-dialog");
  const statTotal = document.getElementById("cust-stat-total");
  const countLabel = document.getElementById("customers-count-label");
  const toast = document.getElementById("customer-status-toast");

  if (!dialog || !form || !openBtn) return;

  openBtn.addEventListener("click", () => {
    dialog.showModal();
    document.getElementById("cust-name")?.focus();
  });
  [closeBtn, cancelBtn].forEach((b) => b?.addEventListener("click", () => dialog.close()));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const name = document.getElementById("cust-name")?.value.trim() || "Client";
    const phone = document.getElementById("cust-phone")?.value.trim() || "";
    const digits = phone.replace(/\D/g, "");

    const card = document.createElement("article");
    card.className = "sale-record-card";
    card.dataset.category = "settled";
    card.dataset.customerCard = "";

    const top = document.createElement("div");
    top.className = "sale-record-top";
    const badge = document.createElement("span");
    badge.className = "item-type-badge";
    badge.dataset.tone = "service";
    badge.textContent = "Settled";
    const phoneSpan = document.createElement("span");
    phoneSpan.className = "item-sku";
    phoneSpan.textContent = phone;
    top.append(badge, phoneSpan);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const title = document.createElement("h3");
    title.className = "item-title";
    title.textContent = name;
    const detail = document.createElement("p");
    detail.className = "item-detail";
    detail.textContent = "Lifetime Spend: $0.00 • 0 orders";
    meta.append(title, detail);

    const actions = document.createElement("div");
    actions.className = "sale-record-actions";
    const due = document.createElement("span");
    due.className = "item-price";
    due.textContent = "$0.00 due";
    const grp = document.createElement("div");
    grp.className = "sale-btn-group";
    const wa = document.createElement("a");
    wa.className = "whatsapp-btn";
    wa.href = digits ? `https://wa.me/${digits}` : "https://wa.me/";
    wa.target = "_blank";
    wa.rel = "noopener";
    wa.textContent = "Message on WhatsApp";
    grp.append(wa);
    actions.append(due, grp);
    card.append(top, meta, actions);
    list.prepend(card);

    const total = list.querySelectorAll("[data-customer-card]").length;
    if (statTotal) statTotal.textContent = String(total);
    if (countLabel) countLabel.textContent = `${total} clients`;
    if (toast) {
      toast.textContent = `Added customer: ${name} (${phone}).`;
      toast.hidden = false;
    }
    form.reset();
    dialog.close();
  });
}

function initSuperAdminPage() {
  const list = document.getElementById("staff-list");
  if (!list) return;

  const staffCount = document.getElementById("sa-staff-count");
  const listLabel = document.getElementById("staff-list-label");
  const toast = document.getElementById("super-admin-toast");

  const dialog = document.getElementById("add-staff-dialog");
  const form = document.getElementById("add-staff-form");
  const openBtn = document.getElementById("open-add-staff-btn");
  const closeBtn = document.getElementById("close-staff-dialog");
  const cancelBtn = document.getElementById("cancel-staff-dialog");

  function refreshStaffCount() {
    const count = list.querySelectorAll("[data-staff-card]").length;
    if (staffCount) staffCount.textContent = `${count} Staff`;
    if (listLabel) listLabel.textContent = `${count} accounts`;
  }

  list.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-revoke-staff]");
    if (!btn) return;
    const card = btn.closest("[data-staff-card]");
    const name = card?.querySelector(".item-title")?.textContent || "Staff";
    card?.remove();
    refreshStaffCount();
    if (toast) {
      toast.textContent = `Revoked admin access for ${name}.`;
      toast.hidden = false;
    }
  });

  if (dialog && form && openBtn) {
    openBtn.addEventListener("click", () => {
      dialog.showModal();
      document.getElementById("staff-name")?.focus();
    });
    [closeBtn, cancelBtn].forEach((b) => b?.addEventListener("click", () => dialog.close()));

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const name = document.getElementById("staff-name")?.value.trim() || "Admin";
      const email = document.getElementById("staff-email")?.value.trim() || "";
      const role = document.getElementById("staff-role")?.value || "Admin • Operations";

      const card = document.createElement("article");
      card.className = "sale-record-card";
      card.dataset.staffCard = "";

      const top = document.createElement("div");
      top.className = "sale-record-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      if (role === "Super Admin") badge.dataset.tone = "service";
      badge.textContent = role;
      const seen = document.createElement("span");
      seen.className = "item-sku";
      seen.textContent = "Invited • Just now";
      top.append(badge, seen);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = name;
      const detail = document.createElement("p");
      detail.className = "item-detail";
      detail.textContent = `${email} • 2FA Pending`;
      meta.append(title, detail);

      const actions = document.createElement("div");
      actions.className = "sale-record-actions";
      const roleTag = document.createElement("span");
      roleTag.className = "item-sku";
      roleTag.textContent = `Role: ${role.split(" • ")[0]}`;
      const grp = document.createElement("div");
      grp.className = "sale-btn-group";
      const revokeBtn = document.createElement("button");
      revokeBtn.type = "button";
      revokeBtn.className = "item-action-btn";
      revokeBtn.dataset.revokeStaff = "";
      revokeBtn.textContent = "Revoke";
      grp.append(revokeBtn);
      actions.append(roleTag, grp);
      card.append(top, meta, actions);
      list.prepend(card);

      refreshStaffCount();
      if (toast) {
        toast.textContent = `Granted ${role} access to ${name}.`;
        toast.hidden = false;
      }
      form.reset();
      dialog.close();
    });
  }
}

function initAdminPlansPage() {
  const grid = document.getElementById("plans-grid");
  const dialog = document.getElementById("add-plan-dialog");
  const form = document.getElementById("add-plan-form");
  const openBtn = document.getElementById("open-add-plan-btn");
  const closeBtn = document.getElementById("close-plan-dialog");
  const cancelBtn = document.getElementById("cancel-plan-dialog");
  const countStat = document.getElementById("plans-count-stat");
  const countLabel = document.getElementById("plans-count-label");
  const toast = document.getElementById("admin-plans-toast");

  if (!grid || !dialog || !form || !openBtn) return;

  openBtn.addEventListener("click", () => {
    dialog.showModal();
    document.getElementById("plan-name")?.focus();
  });
  [closeBtn, cancelBtn].forEach((b) => b?.addEventListener("click", () => dialog.close()));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const name = document.getElementById("plan-name")?.value.trim() || "New Plan";
    const price = Number(document.getElementById("plan-price")?.value || 0);
    const desc = document.getElementById("plan-desc")?.value.trim() || "Standard features";

    const card = document.createElement("article");
    card.className = "item-card";

    const top = document.createElement("div");
    top.className = "item-card-top";
    const badge = document.createElement("span");
    badge.className = "item-type-badge";
    badge.dataset.tone = "service";
    badge.textContent = "New Tier";
    const stores = document.createElement("span");
    stores.className = "item-sku";
    stores.textContent = "0 stores";
    top.append(badge, stores);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const title = document.createElement("h3");
    title.className = "item-title";
    title.textContent = name;
    const detail = document.createElement("p");
    detail.className = "item-detail";
    detail.textContent = desc;
    meta.append(title, detail);

    const footer = document.createElement("div");
    footer.className = "item-footer";
    const priceEl = document.createElement("span");
    priceEl.className = "item-price";
    priceEl.textContent = formatMoney(price);
    const unit = document.createElement("span");
    unit.className = "item-price-unit";
    unit.textContent = " /mo";
    priceEl.append(unit);
    const active = document.createElement("span");
    active.className = "item-sku";
    active.textContent = "Active";
    footer.append(priceEl, active);

    card.append(top, meta, footer);
    grid.append(card);

    const total = grid.children.length;
    if (countStat) countStat.textContent = String(total);
    if (countLabel) countLabel.textContent = `${total} plans`;
    if (toast) {
      toast.textContent = `Published plan: ${name} (${formatMoney(price)}/mo).`;
      toast.hidden = false;
    }

    form.reset();
    dialog.close();
  });
}

function initAdminSupportPage() {
  const list = document.getElementById("tickets-list");
  if (!list) return;

  const statOpen = document.getElementById("sup-stat-open");
  const statEsc = document.getElementById("sup-stat-esc");
  const statRes = document.getElementById("sup-stat-res");
  const openCountHeading = document.getElementById("support-open-count");
  const toast = document.getElementById("admin-support-toast");

  const dialog = document.getElementById("broadcast-dialog");
  const form = document.getElementById("broadcast-form");
  const openBtn = document.getElementById("open-broadcast-btn");
  const closeBtn = document.getElementById("close-broadcast-dialog");
  const cancelBtn = document.getElementById("cancel-broadcast-dialog");
  const broadcastsList = document.getElementById("broadcasts-list");

  function refreshStats() {
    const cards = Array.from(list.querySelectorAll("[data-ticket-card]"));
    let open = 0;
    let esc = 0;
    let res = 0;
    cards.forEach((c) => {
      const cat = c.dataset.category || "";
      if (cat === "open") open += 1;
      else if (cat === "escalated") esc += 1;
      else if (cat === "resolved") res += 1;
    });
    if (statOpen) statOpen.textContent = String(open);
    if (statEsc) statEsc.textContent = String(esc);
    if (statRes) statRes.textContent = String(res);
    if (openCountHeading) openCountHeading.textContent = `${open + esc} Open`;
  }

  list.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-resolve-ticket]");
    if (!btn) return;
    const card = btn.closest("[data-ticket-card]");
    const badge = card?.querySelector("[data-ticket-badge]");
    const title = card?.querySelector(".item-title")?.textContent || "Ticket";
    if (!card || !badge) return;

    card.dataset.category = "resolved";
    badge.dataset.tone = "service";
    badge.textContent = "Resolved";
    btn.remove();
    refreshStats();
    if (toast) {
      toast.textContent = `Marked resolved: ${title}.`;
      toast.hidden = false;
    }
  });

  if (dialog && form && openBtn) {
    openBtn.addEventListener("click", () => {
      dialog.showModal();
      document.getElementById("bc-subject")?.focus();
    });
    [closeBtn, cancelBtn].forEach((b) => b?.addEventListener("click", () => dialog.close()));

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const audience = document.getElementById("bc-audience")?.value || "All 48 Stores";
      const subject = document.getElementById("bc-subject")?.value.trim() || "Announcement";

      if (broadcastsList) {
        const li = document.createElement("li");
        li.className = "activity-item";
        const left = document.createElement("div");
        left.className = "activity-left";
        const icon = document.createElement("span");
        icon.className = "activity-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = "i";
        const info = document.createElement("div");
        info.className = "activity-info";
        const t = document.createElement("p");
        t.className = "activity-title";
        t.textContent = subject;
        const d = document.createElement("p");
        d.className = "activity-date";
        d.textContent = `Audience: ${audience} • Just now`;
        info.append(t, d);
        left.append(icon, info);
        const status = document.createElement("span");
        status.className = "item-sku";
        status.textContent = "Delivered";
        li.append(left, status);
        broadcastsList.prepend(li);
      }

      if (toast) {
        toast.textContent = `Broadcast sent to ${audience}: "${subject}".`;
        toast.hidden = false;
      }
      form.reset();
      dialog.close();
    });
  }
}

function initAdminReportsPage() {
  const periodBtns = document.querySelectorAll("[data-admin-period]");
  const entitySelect = document.getElementById("statement-entity-select");
  const tabBtns = document.querySelectorAll("[data-stmt-tab]");
  const sections = document.querySelectorAll("[data-stmt-section]");

  if (!periodBtns.length || !entitySelect) return;

  const MULTIPLIER = {
    period: { month: 1, q4: 2.85, ytd: 10.6 },
    entity: {
      platform: { label: "Platform Consolidated", scale: 1 },
      northstar: { label: "Northstar Studio LLC", scale: 0.28 },
      bluewave: { label: "Bluewave Roasters", scale: 0.14 },
    },
  };

  let activePeriod = "month";
  let activeEntity = "platform";

  function renderStatements() {
    const pMult = MULTIPLIER.period[activePeriod] || 1;
    const ent = MULTIPLIER.entity[activeEntity] || MULTIPLIER.entity.platform;
    const m = pMult * ent.scale;

    const txFees = Math.round(7123 * m);
    const subsRev = Math.round(4820 * m);
    const directSales = Math.round(7123 * m);
    const totalRev = txFees + subsRev + directSales;

    const gwFees = Math.round(1680 * m);
    const waCost = Math.round(740 * m);
    const cogsDirect = gwFees + waCost;
    const grossProfit = totalRev - cogsDirect;

    const cloud = Math.round(1890 * m);
    const ops = Math.round(2416 * m);
    const mkt = Math.round(1000 * m);
    const opex = cloud + ops + mkt;
    const netProfit = grossProfit - opex;

    const openMat = Math.round(24500 * ent.scale);
    const purchMat = Math.round(38200 * m);
    const closeMat = Math.round(19800 * ent.scale);
    const matUsed = openMat + purchMat - closeMat;
    const labor = Math.round(26400 * m);
    const overhead = Math.round(12800 * m);
    const totalMfg = matUsed + labor + overhead;
    const wipAdj = Math.round(2100 * m);
    const cogm = totalMfg + wipAdj;
    const fgAdj = Math.round(4600 * m);
    const cogs = cogm - fgAdj;

    const grossMargin = totalRev > 0 ? Math.round((grossProfit / totalRev) * 100) : 0;
    const opMargin = totalRev > 0 ? Math.round((netProfit / totalRev) * 100) : 0;

    const periodLabel = activePeriod === "month" ? "This Month" : activePeriod === "q4" ? "Q4 2026" : "Year to Date";
    const scopeBadge = document.getElementById("stmt-scope-badge");
    if (scopeBadge) scopeBadge.textContent = `${ent.label} • ${periodLabel}`;

    const balEl = document.getElementById("wallet-balance");
    const subEl = document.getElementById("wallet-submetrics");
    const toggleBtn = document.getElementById("toggle-balance-btn");
    if (balEl && subEl) {
      const rawBal = formatMoney(netProfit);
      const rawSub = `Rev ${formatMoney(totalRev).replace(/\.00$/, "")} • COGS ${formatMoney(cogsDirect).replace(/\.00$/, "")} • OpEx ${formatMoney(opex).replace(/\.00$/, "")}`;
      balEl.dataset.raw = rawBal;
      subEl.dataset.raw = rawSub;
      if (toggleBtn?.getAttribute("aria-pressed") !== "true") {
        balEl.textContent = rawBal;
        subEl.textContent = rawSub;
      }
    }

    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    set("stmt-gross-margin", `${grossMargin}%`);
    set("stmt-cogm", formatMoney(cogm).replace(/\.00$/, ""));
    set("stmt-net-cash", `+${formatMoney(netProfit + Math.round(2760 * m)).replace(/\.00$/, "")}`);
    set("stmt-op-margin-text", `${opMargin}% net operating margin`);
    const bar = document.getElementById("stmt-op-margin-bar");
    if (bar) {
      bar.value = Math.max(0, Math.min(100, opMargin));
      bar.textContent = `${opMargin}%`;
    }

    set("pnl-tx-fees", formatMoney(txFees));
    set("pnl-subs-rev", formatMoney(subsRev));
    set("pnl-direct-sales", formatMoney(directSales));
    set("pnl-total-rev", formatMoney(totalRev));
    set("pnl-gw-fees", formatMoney(gwFees));
    set("pnl-wa-cost", formatMoney(waCost));
    set("pnl-gross-profit", formatMoney(grossProfit));
    set("pnl-cloud", formatMoney(cloud));
    set("pnl-ops", formatMoney(ops));
    set("pnl-mkt", formatMoney(mkt));
    set("pnl-net-profit", formatMoney(netProfit));

    set("mfg-open-mat", formatMoney(openMat));
    set("mfg-purch-mat", formatMoney(purchMat));
    set("mfg-close-mat", `(${formatMoney(closeMat)})`);
    set("mfg-mat-used", formatMoney(matUsed));
    set("mfg-labor", formatMoney(labor));
    set("mfg-overhead", formatMoney(overhead));
    set("mfg-total-cost", formatMoney(totalMfg));
    set("mfg-wip-adj", formatMoney(wipAdj));
    set("mfg-cogm", formatMoney(cogm));
    set("mfg-fg-adj", `(${formatMoney(fgAdj)})`);
    set("mfg-cogs", formatMoney(cogs));

    set("cf-inflow", formatMoney(totalRev));
    set("cf-outflow", `(${formatMoney(cogsDirect + opex)})`);
    set("cf-op", formatMoney(netProfit));
    set("cf-escrow", `+${formatMoney(Math.round(2760 * m))}`);
    set("cf-net", `+${formatMoney(netProfit + Math.round(2760 * m))}`);
  }

  periodBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activePeriod = btn.dataset.adminPeriod || "month";
      periodBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      renderStatements();
    });
  });

  entitySelect.addEventListener("change", () => {
    activeEntity = entitySelect.value;
    renderStatements();
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.stmtTab || "all";
      tabBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      sections.forEach((sec) => {
        sec.hidden = !(tab === "all" || sec.dataset.stmtSection === tab);
      });
    });
  });

  document.getElementById("print-stmt-btn")?.addEventListener("click", () => window.print());

  document.getElementById("export-stmt-csv")?.addEventListener("click", () => {
    const rows = ["Statement,Line Item,Amount"];
    sections.forEach((sec) => {
      const heading = sec.querySelector("h2")?.textContent || "Statement";
      sec.querySelectorAll(".statement-row").forEach((r) => {
        const spans = r.querySelectorAll("span");
        const label = spans[0]?.textContent?.trim() || "";
        const amt = spans[1]?.textContent?.trim() || "";
        rows.push(`"${heading}","${label}","${amt}"`);
      });
    });
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pandora-financial-statements-${activeEntity}-${activePeriod}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function initMobileNavDrawer() {
  const sidebar = document.querySelector(".desktop-sidebar");
  const headerInner = document.querySelector(".app-header .header-inner");
  if (!sidebar || !headerInner) return;

  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "icon-btn mobile-menu-btn";
  menuBtn.setAttribute("aria-label", "Open navigation menu");
  menuBtn.setAttribute("aria-controls", "mobile-nav-dialog");
  menuBtn.setAttribute("aria-expanded", "false");
  menuBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`;
  headerInner.prepend(menuBtn);

  const dialog = document.createElement("dialog");
  dialog.id = "mobile-nav-dialog";
  dialog.className = "mobile-nav-dialog";
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-label", "Full navigation");

  const header = document.createElement("div");
  header.className = "mobile-nav-header";
  const brandClone = sidebar.querySelector(".brand-lockup")?.cloneNode(true);
  if (brandClone) header.append(brandClone);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "icon-btn";
  closeBtn.setAttribute("aria-label", "Close navigation menu");
  closeBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
  header.append(closeBtn);
  dialog.append(header);

  const navClone = sidebar.querySelector("nav")?.cloneNode(true);
  if (navClone) dialog.append(navClone);

  const promoClone = sidebar.querySelector(".sidebar-promo")?.cloneNode(true);
  if (promoClone) dialog.append(promoClone);

  document.body.append(dialog);

  menuBtn.addEventListener("click", () => {
    dialog.showModal();
    menuBtn.setAttribute("aria-expanded", "true");
  });

  closeBtn.addEventListener("click", () => dialog.close());

  dialog.addEventListener("close", () => {
    menuBtn.setAttribute("aria-expanded", "false");
  });

  dialog.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      dialog.close();
    }
  });
}


const MASCOT_SVG = `
      <svg class="auth-chest-illustration" viewBox="0 0 240 220" focusable="false">
        <defs>
          <linearGradient id="chest-lid" x1="0" y1="0" x2=".88" y2="1">
            <stop offset="0" stop-color="#d0a8ff"/>
            <stop offset=".28" stop-color="#a36bff"/>
            <stop offset=".72" stop-color="#7839e2"/>
            <stop offset="1" stop-color="#4b1da9"/>
          </linearGradient>
          <linearGradient id="chest-body" x1="0" y1="0" x2="1" y2=".7">
            <stop offset="0" stop-color="#a76bff"/>
            <stop offset=".22" stop-color="#813fe9"/>
            <stop offset=".72" stop-color="#672dc9"/>
            <stop offset="1" stop-color="#42178c"/>
          </linearGradient>
          <linearGradient id="chest-side" x1="0" y1="0" x2="1" y2=".2">
            <stop offset="0" stop-color="#5420aa"/>
            <stop offset="1" stop-color="#301064"/>
          </linearGradient>
          <linearGradient id="chest-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#5520a8"/>
            <stop offset=".55" stop-color="#3d167f"/>
            <stop offset="1" stop-color="#2d105e"/>
          </linearGradient>
          <linearGradient id="chest-gold" x1="0" y1="0" x2=".85" y2="1">
            <stop offset="0" stop-color="#fff5b2"/>
            <stop offset=".3" stop-color="#ffd85b"/>
            <stop offset=".7" stop-color="#f2a91e"/>
            <stop offset="1" stop-color="#b96a0d"/>
          </linearGradient>
          <linearGradient id="chest-gold-edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#fff0a0"/>
            <stop offset=".48" stop-color="#ffca36"/>
            <stop offset="1" stop-color="#bd7412"/>
          </linearGradient>
          <radialGradient id="chest-gloss" cx=".28" cy=".12" r=".92">
            <stop offset="0" stop-color="#fff" stop-opacity=".28"/>
            <stop offset=".48" stop-color="#fff" stop-opacity=".06"/>
            <stop offset="1" stop-color="#1b0842" stop-opacity=".22"/>
          </radialGradient>
          <radialGradient id="chest-success-glow">
            <stop offset="0" stop-color="#fff4b8" stop-opacity=".95"/>
            <stop offset="1" stop-color="#ffc84b" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse class="mascot-shadow" cx="120" cy="195" rx="70" ry="10"/>
        <ellipse class="mascot-success-glow" cx="120" cy="77" rx="55" ry="43" fill="url(#chest-success-glow)"/>
        <g class="mascot-sparkles" aria-hidden="true">
          <path class="mascot-sparkle" d="m23 91 5 12 12 5-12 5-5 12-5-12-12-5 12-5z"/>
          <path class="mascot-sparkle" d="m218 73 4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/>
          <path class="mascot-sparkle" d="m192 24 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>
          <circle class="mascot-sparkle" cx="44" cy="54" r="3"/>
          <circle class="mascot-sparkle" cx="202" cy="119" r="3"/>
        </g>
        <g class="mascot-body">
          <path d="m192 94 18 11v65l-17 11z" fill="url(#chest-side)" stroke="#33106f" stroke-width="2"/>
          <rect x="31" y="82" width="170" height="98" rx="21" fill="url(#chest-body)" stroke="#c29aff" stroke-opacity=".72" stroke-width="3"/>
          <rect x="31" y="82" width="170" height="98" rx="21" fill="url(#chest-gloss)"/>
          <path d="M47 98v64" stroke="#d8baff" stroke-linecap="round" stroke-opacity=".42" stroke-width="3"/>
          <path d="M187 99v63" stroke="#2d0b63" stroke-linecap="round" stroke-opacity=".52" stroke-width="5"/>
          <rect x="53" y="104" width="126" height="61" rx="13" fill="url(#chest-face)" stroke="#b88aff" stroke-opacity=".6" stroke-width="2"/>
          <path d="M62 111h107" stroke="#e1caff" stroke-linecap="round" stroke-opacity=".18" stroke-width="2"/>
          <rect x="38" y="91" width="13" height="78" rx="6" fill="url(#chest-gold)" stroke="#b97413" stroke-width="1.5"/>
          <path d="M42 96v66" stroke="#fff1a7" stroke-linecap="round" stroke-opacity=".78" stroke-width="2"/>
          <rect x="181" y="91" width="13" height="78" rx="6" fill="url(#chest-gold)" stroke="#a75b0a" stroke-width="1.5"/>
          <path d="M184 97v64" stroke="#fff0a1" stroke-linecap="round" stroke-opacity=".45" stroke-width="1.5"/>
          <path d="M34 95h164" fill="none" stroke="url(#chest-gold-edge)" stroke-width="10"/>
          <path d="M37 99h158" fill="none" stroke="#fff2a1" stroke-opacity=".65" stroke-width="1.5"/>
          <path d="M45 174h145" fill="none" stroke="#391276" stroke-linecap="round" stroke-opacity=".46" stroke-width="3"/>
          <g class="mascot-cheeks" fill="#ff91c9" opacity=".8">
            <ellipse cx="76" cy="146" rx="7" ry="4"/>
            <ellipse cx="164" cy="146" rx="7" ry="4"/>
          </g>
          <g class="mascot-face">
            <g class="mascot-open-eyes">
              <ellipse cx="91" cy="131" rx="12" ry="14" fill="#fff"/>
              <ellipse cx="149" cy="131" rx="12" ry="14" fill="#fff"/>
              <ellipse class="mascot-pupil" cx="94" cy="133" rx="5.6" ry="7" fill="#21134b"/>
              <ellipse class="mascot-pupil" cx="152" cy="133" rx="5.6" ry="7" fill="#21134b"/>
              <circle cx="96" cy="130" r="1.8" fill="#fff"/>
              <circle cx="154" cy="130" r="1.8" fill="#fff"/>
            </g>
            <g class="mascot-closed-eyes" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="4">
              <path d="M79 133q12 11 24 0"/>
              <path d="M137 133q12 11 24 0"/>
            </g>
            <path class="mascot-mouth-smile" d="M107 151q13 13 26 0" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="4.5"/>
            <path class="mascot-mouth-sad" d="M107 159q13-12 26 0" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="4.5"/>
            <path class="mascot-mouth-excited" d="M108 150q12 17 24 0q-1 16-12 16t-12-16" fill="#fff" stroke="#fff" stroke-linejoin="round" stroke-width="2"/>
          </g>
        </g>
        <g class="mascot-lid">
          <path d="M31 91V68c0-35 35-54 85-54s85 19 85 54v23z" fill="url(#chest-lid)" stroke="#d4b8ff" stroke-width="3"/>
          <path d="M34 69c0-33 34-51 82-51s82 18 82 51" fill="none" stroke="#f1e4ff" stroke-linecap="round" stroke-opacity=".45" stroke-width="2"/>
          <path d="M52 56c7-17 21-27 40-31" fill="none" stroke="#f1deff" stroke-linecap="round" stroke-width="6" opacity=".82"/>
          <path d="M45 81c17 8 45 12 71 12s54-4 71-12v13H45z" fill="#4a1a99" opacity=".7"/>
          <path d="M34 88c20 8 50 12 82 12s62-4 82-12" fill="none" stroke="url(#chest-gold-edge)" stroke-linecap="round" stroke-width="9"/>
          <path d="M41 88c19 7 46 10 75 10s56-3 75-10" fill="none" stroke="#fff0a1" stroke-opacity=".7" stroke-width="1.5"/>
        </g>
        <g class="mascot-lock">
          <path d="M109 91v-9a11 11 0 0 1 22 0v9" fill="none" stroke="#8c4c0a" stroke-linecap="round" stroke-width="7"/>
          <path d="M110 90v-8a10 10 0 0 1 20 0v8" fill="none" stroke="url(#chest-gold-edge)" stroke-linecap="round" stroke-width="5"/>
          <rect x="101" y="87" width="38" height="34" rx="9" fill="#9d570d"/>
          <rect x="101" y="84" width="38" height="34" rx="9" fill="url(#chest-gold)" stroke="#fff1a4" stroke-width="2"/>
          <path d="M106 90q14-7 28 0" fill="none" stroke="#fff8d0" stroke-linecap="round" stroke-opacity=".8" stroke-width="2"/>
          <circle cx="120" cy="98" r="3.5" fill="#70410b"/>
          <path d="M120 101v7" stroke="#70410b" stroke-linecap="round" stroke-width="2.8"/>
        </g>
      </svg>`;

function initAuthPages() {
  const shell = document.querySelector(".auth-shell");
  if (!shell) return;

  const mascot = shell.querySelector("[data-auth-mascot]");
  const mascotMessage = shell.querySelector("[data-mascot-message]");
  const toast = document.getElementById("auth-status-toast");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const moodMessages = {
    idle: mascotMessage?.textContent.trim() || "I'll keep an eye on the details.",
    watching: "I'm following along.",
    password: "Eyes closed. Your password is yours.",
    error: "That doesn't look quite right yet.",
    success: "Looking good. Let's get you started!",
  };
  let activeMood = "";
  let typingTimer = 0;

  if (mascot) {
    mascot.innerHTML = MASCOT_SVG;
  }

  function typeMascotMessage(text) {
    if (!mascotMessage) return;
    window.clearTimeout(typingTimer);

    if (reduceMotion) {
      mascotMessage.textContent = text;
      return;
    }

    mascotMessage.textContent = "";
    let index = 0;
    const typeNextCharacter = () => {
      index += 1;
      mascotMessage.textContent = text.slice(0, index);
      if (index < text.length) {
        typingTimer = window.setTimeout(typeNextCharacter, 18);
      }
    };
    typeNextCharacter();
  }

  function lookAtInput(input) {
    if (!mascot || !input) return;

    const mascotRect = mascot.getBoundingClientRect();
    const inputRect = input.getBoundingClientRect();
    let gazeX = Math.max(-1, Math.min(1, ((inputRect.left + inputRect.width / 2) - (mascotRect.left + mascotRect.width / 2)) / 120)) * 3.5;
    const gazeY = Math.max(-1, Math.min(1, ((inputRect.top + inputRect.height / 2) - (mascotRect.top + mascotRect.height / 2)) / 120)) * 3;

    if (["text", "search", "tel", "url", "password"].includes(input.type) && typeof input.selectionStart === "number" && input.value.length) {
      gazeX += ((input.selectionStart / input.value.length) - 0.5) * 1.5;
    }

    mascot.style.setProperty("--gaze-x", `${gazeX.toFixed(2)}px`);
    mascot.style.setProperty("--gaze-y", `${gazeY.toFixed(2)}px`);
  }

  function setMascotMood(mood, input) {
    if (!mascot) return;
    mascot.dataset.mood = mood;
    if (activeMood !== mood) {
      typeMascotMessage(moodMessages[mood] || moodMessages.idle);
      activeMood = mood;
    }

    if (input && ["watching", "password", "error"].includes(mood)) {
      lookAtInput(input);
    } else {
      mascot.style.setProperty("--gaze-x", "0px");
      mascot.style.setProperty("--gaze-y", "0px");
    }
  }

  setMascotMood("idle");

  function updateMoodForInput(input) {
    const form = input.closest(".auth-form");
    const resetPassword = document.getElementById("reset-password");
    const isMismatchedConfirmation = input.id === "reset-confirm" && input.value && resetPassword && input.value !== resetPassword.value;

    if (isMismatchedConfirmation || (form?.dataset.submitted === "true" && !input.checkValidity())) {
      setMascotMood("error", input);
    } else if (input.type === "password") {
      setMascotMood("password", input);
    } else {
      setMascotMood("watching", input);
    }
  }

  shell.addEventListener("focusin", (event) => {
    const input = event.target.closest("input, textarea, select");
    if (input && shell.contains(input)) updateMoodForInput(input);
  });

  shell.addEventListener("input", (event) => {
    const input = event.target.closest("input, textarea, select");
    if (input && shell.contains(input)) updateMoodForInput(input);
  });

  shell.addEventListener("focusout", (event) => {
    const input = event.target.closest("input, textarea, select");
    if (!input || !shell.contains(input)) return;

    window.setTimeout(() => {
      const activeForm = document.activeElement.closest?.(".auth-form");
      if (activeForm !== input.closest(".auth-form") && mascot?.dataset.mood !== "error" && mascot?.dataset.mood !== "success") {
        setMascotMood("idle");
      }
    }, 40);
  });

  shell.querySelectorAll(".auth-form .form-field").forEach((field) => {
    field.classList.add("auth-reveal-field");
  });
  const revealFields = shell.querySelectorAll(".auth-reveal-field");
  if ("IntersectionObserver" in window && revealFields.length) {
    shell.classList.add("auth-motion-ready");
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
    revealFields.forEach((field) => revealObserver.observe(field));
  } else {
    revealFields.forEach((field) => field.classList.add("is-visible"));
  }

  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.togglePassword;
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;
      const isVisible = input.type === "text";
      input.type = isVisible ? "password" : "text";
      btn.textContent = isVisible ? "Show" : "Hide";
      btn.setAttribute("aria-pressed", String(!isVisible));
      btn.setAttribute("aria-label", isVisible ? "Show password" : "Hide password");
      updateMoodForInput(input);
    });
  });

  const resetPwd = document.getElementById("reset-password");
  const resetConfirm = document.getElementById("reset-confirm");
  if (resetPwd && resetConfirm) {
    const checkMatch = () => {
      if (resetConfirm.value && resetConfirm.value !== resetPwd.value) {
        resetConfirm.setCustomValidity("Passwords do not match.");
      } else {
        resetConfirm.setCustomValidity("");
      }
      if (document.activeElement === resetConfirm) updateMoodForInput(resetConfirm);
    };
    resetPwd.addEventListener("input", checkMatch);
    resetConfirm.addEventListener("input", checkMatch);
  }

  const resendBtn = document.getElementById("resend-otp-btn");
  resendBtn?.addEventListener("click", () => {
    if (toast) {
      toast.textContent = "A fresh 6-digit verification code has been sent.";
      toast.hidden = false;
    }
    setMascotMood("success");
  });

  const authForm = document.querySelector("[data-auth-form]");
  if (authForm) {
    authForm.addEventListener("invalid", (event) => {
      authForm.dataset.submitted = "true";
      setMascotMood("error", event.target);
    }, true);

    authForm.addEventListener("submit", (event) => {
      event.preventDefault();
      authForm.dataset.submitted = "true";
      if (!authForm.reportValidity()) {
        setMascotMood("error", authForm.querySelector(":invalid"));
        return;
      }

      const kind = authForm.dataset.authForm;
      setMascotMood("success");

      if (kind === "login") {
        if (toast) {
          toast.textContent = "Signed in. Opening your dashboard…";
          toast.hidden = false;
        }
        window.setTimeout(() => {
          window.location.href = "../home.html";
        }, 600);
        return;
      }
      if (kind === "verify") {
        if (toast) {
          toast.textContent = "Email verified. Let's tailor your workspace…";
          toast.hidden = false;
        }
        window.setTimeout(() => {
          window.location.href = "onboarding.html";
        }, 600);
        return;
      }
      if (kind === "register") {
        const storeInput = authForm.querySelector('[name="store_name"]');
        const phoneInput = authForm.querySelector('[name="whatsapp"]');
        const emailInput = authForm.querySelector('[name="email"]');
        try {
          const settings = loadVendorSettings();
          if (storeInput?.value.trim()) settings.storeName = storeInput.value.trim();
          if (phoneInput?.value.trim()) settings.whatsapp = phoneInput.value.trim();
          if (emailInput?.value.trim()) settings.email = emailInput.value.trim();
          saveVendorSettings(settings);
        } catch {
          // Ignore storage errors
        }
        if (toast) {
          toast.textContent = "Store details saved. Let's verify your account…";
          toast.hidden = false;
        }
        window.setTimeout(() => {
          window.location.href = "verify-email.html";
        }, 600);
        return;
      }
      if (kind === "forgot" && toast) {
        toast.textContent = "Reset link sent! Check your inbox or open Reset Password below.";
        toast.hidden = false;
      }
      if (kind === "reset" && toast) {
        toast.textContent = "Password updated! Redirecting to Sign In...";
        toast.hidden = false;
        window.setTimeout(() => {
          window.location.href = "login.html";
        }, 1000);
      }
    });
  }
}

function initLandingMenu() {
  const menu = document.getElementById("landing-mobile-menu");
  const toggle = document.querySelector("[data-landing-menu-toggle]");
  if (!menu) return;

  const syncState = () => {
    const open = menu.matches(":popover-open");
    toggle?.setAttribute("aria-expanded", String(open));
    toggle?.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };

  menu.addEventListener("toggle", syncState);

  menu.addEventListener("click", (event) => {
    if (!event.target.closest(".landing-menu-item")) return;
    if (menu.matches(":popover-open")) menu.hidePopover();
  });
}

function initLandingMascot() {
  document.querySelectorAll("[data-landing-mascot]").forEach((mascot) => {
    mascot.innerHTML = MASCOT_SVG;
    mascot.dataset.mood = "idle";
  });
}

function initLandingVideoModal() {
  const dialog = document.getElementById("demo-video-dialog");
  const triggers = document.querySelectorAll("[data-open-demo-video]");
  const closeBtn = document.getElementById("close-demo-video");
  const video = document.getElementById("demo-video-player");

  if (!dialog || !triggers.length || !video) return;

  triggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const menu = trigger.closest("[popover]");
      if (menu && menu.matches(":popover-open")) {
        menu.hidePopover();
      }
      if (!video.getAttribute("src") && video.dataset.src) {
        video.setAttribute("src", video.dataset.src);
      }
      dialog.showModal();
      video.play().catch(() => {});
    });
  });

  const stopVideo = () => {
    video.pause();
    video.currentTime = 0;
  };

  closeBtn?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", stopVideo);
}

const CUSTOMER_ORDERS_STORAGE_KEY = "pb-customer-orders";
const VENDOR_WHATSAPP_PHONE = "15550100";

const STOREFRONT_ORDER_META = {
  "SKU-1042": { desc: "Portable wireless card & QR checkout terminal" },
  "SKU-3190": { desc: "Adjustable brushed aluminum desk stand" },
  "SKU-8821": { desc: "80mm BPA-free thermal receipt rolls (10-pack)" },
  "SVC-204": { desc: "Billable hourly consulting session" },
  "SVC-512": { desc: "Fixed package · 5-day delivery" },
  "SUB-089": { desc: "Recurring monthly managed hosting & support" },
};

const ORDER_STATUS_INFO = {
  pending_approval: { label: "Pending Approval", tone: "warning" },
  awaiting_payment: { label: "Awaiting Payment", tone: "gold" },
  payment_submitted: { label: "Payment Reported", tone: "service" },
  paid: { label: "Paid", tone: "service" },
  rejected: { label: "Declined", tone: "danger" },
};

const DEFAULT_CUSTOMER_ORDERS = [
  {
    id: "ORD-3041",
    createdAt: "Today, 2:10 PM",
    status: "pending_approval",
    customerName: "Bluewave Cafe",
    customerPhone: "+1 555-0148",
    customerEmail: "orders@bluewavecafe.example",
    notes: "Please confirm stock before 5 PM for courier pickup.",
    paymentRef: "",
    items: [
      { sku: "SKU-1042", name: "Wireless POS Terminal", type: "product", unit: "", qty: 2, unitPrice: 289, lineTotal: 578 },
      { sku: "SKU-3190", name: "Ergonomic Aluminum Stand", type: "product", unit: "", qty: 1, unitPrice: 79, lineTotal: 79 },
    ],
    subtotal: 657,
    discount: 0,
    tax: 0,
    total: 657,
  },
  {
    id: "ORD-3040",
    createdAt: "Yesterday, 4:35 PM",
    status: "awaiting_payment",
    customerName: "Nova Retail",
    customerPhone: "+1 555-0177",
    customerEmail: "ap@novaretail.example",
    notes: "Send payment link so finance can process transfer today.",
    paymentRef: "",
    items: [
      { sku: "SVC-512", name: "UX & Accessibility Audit", type: "service", unit: "/pkg", qty: 1, unitPrice: 1850, lineTotal: 1850 },
      { sku: "SUB-089", name: "Managed Hosting Retainer", type: "subscription", unit: "/mo", qty: 1, unitPrice: 450, lineTotal: 450 },
    ],
    subtotal: 2300,
    discount: 0,
    tax: 0,
    total: 2300,
  },
];

function getPageAbsoluteUrl(relativePath) {
  try {
    return new URL(relativePath, window.location.href).href;
  } catch {
    return relativePath;
  }
}

function loadCustomerOrders() {
  try {
    const raw = localStorage.getItem(CUSTOMER_ORDERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  const seeded = DEFAULT_CUSTOMER_ORDERS.map((order) => ({
    ...order,
    items: order.items.map((item) => ({ ...item })),
  }));
  saveCustomerOrders(seeded);
  return seeded;
}

function saveCustomerOrders(orders) {
  try {
    localStorage.setItem(CUSTOMER_ORDERS_STORAGE_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage access errors
  }
}

const VENDOR_SETTINGS_STORAGE_KEY = "pb-vendor-settings";

const WEEK_DAYS = [
  { key: "mon", label: "Monday", short: "Mon" },
  { key: "tue", label: "Tuesday", short: "Tue" },
  { key: "wed", label: "Wednesday", short: "Wed" },
  { key: "thu", label: "Thursday", short: "Thu" },
  { key: "fri", label: "Friday", short: "Fri" },
  { key: "sat", label: "Saturday", short: "Sat" },
  { key: "sun", label: "Sunday", short: "Sun" },
];

const DEFAULT_VENDOR_SETTINGS = {
  storeName: "Northstar Studio LLC",
  storeStatus: "open",
  tagline: "POS hardware, accessories & consulting services",
  whatsapp: "+1 555-0100",
  email: "hello@northstarstudio.example",
  address: "240 Market Street, Suite 4B",
  currency: "USD",
  timezone: "America/New_York",
  awayMessage: "We are currently closed. You can still browse and leave an order request.",
  hours: {
    mon: { open: true, start: "09:00", end: "18:00" },
    tue: { open: true, start: "09:00", end: "18:00" },
    wed: { open: true, start: "09:00", end: "18:00" },
    thu: { open: true, start: "09:00", end: "18:00" },
    fri: { open: true, start: "09:00", end: "18:00" },
    sat: { open: true, start: "10:00", end: "16:00" },
    sun: { open: false, start: "10:00", end: "16:00" },
  },
  enableDelivery: true,
  enablePickup: true,
  enableServices: true,
  deliveryTime: "Same day (2–4 hrs)",
  pickupTime: "Ready in 45 mins after confirmation",
  deliveryFee: 0,
  freeDeliveryMin: 250,
  sameDayCutoff: "16:00",
  deliveryAreas: "Metro area same-day courier. Nationwide shipping takes 2–4 business days.",
  payTransfer: true,
  payCard: true,
  payCash: true,
  paymentLinkUrl: "",
  paymentInstructions: "Include your Order ID as transfer reference for faster confirmation.",
  bankAccounts: [
    {
      id: "bank-1",
      bankName: "First Republic Bank",
      accountName: "Northstar Studio LLC",
      accountNumber: "0194827563",
      routingCode: "021000021",
      isPrimary: true,
    },
  ],
  requireApproval: true,
  allowBackorders: false,
  minOrderAmount: 0,
  taxRate: 0,
  orderPrefix: "ORD",
  receiptFooter: "Thank you for shopping with Northstar Studio LLC!",
  orderLinkGreeting: "Hi! Browse our available products and services and place your order here:",
  notifyNewOrders: true,
  notifyPayments: true,
  notifyLowStock: true,
};

function cloneDefaultVendorSettings() {
  return {
    ...DEFAULT_VENDOR_SETTINGS,
    hours: Object.fromEntries(
      Object.entries(DEFAULT_VENDOR_SETTINGS.hours).map(([k, v]) => [k, { ...v }]),
    ),
    bankAccounts: DEFAULT_VENDOR_SETTINGS.bankAccounts.map((acct) => ({ ...acct })),
  };
}

function loadVendorSettings() {
  const fallback = cloneDefaultVendorSettings();
  try {
    const raw = localStorage.getItem(VENDOR_SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    const mergedHours = { ...fallback.hours };
    WEEK_DAYS.forEach(({ key }) => {
      if (parsed.hours && parsed.hours[key]) {
        mergedHours[key] = {
          open: Boolean(parsed.hours[key].open),
          start: parsed.hours[key].start || fallback.hours[key].start,
          end: parsed.hours[key].end || fallback.hours[key].end,
        };
      }
    });
    const bankAccounts = Array.isArray(parsed.bankAccounts)
      ? parsed.bankAccounts.filter((b) => b && b.bankName && b.accountNumber)
      : fallback.bankAccounts;
    return {
      ...fallback,
      ...parsed,
      hours: mergedHours,
      bankAccounts,
    };
  } catch {
    return fallback;
  }
}

function saveVendorSettings(settings) {
  try {
    localStorage.setItem(VENDOR_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage access errors
  }
}

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function getTodayDayKey() {
  const map = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return map[new Date().getDay()] || "mon";
}

function getTodayHoursText(settings) {
  const key = getTodayDayKey();
  const dayMeta = WEEK_DAYS.find((d) => d.key === key);
  const slot = settings.hours?.[key];
  if (!slot || !slot.open) return `${dayMeta?.short || "Today"}: Closed`;
  return `${dayMeta?.short || "Today"}: ${formatTime12h(slot.start)} – ${formatTime12h(slot.end)}`;
}

function isStoreCurrentlyOpen(settings) {
  if (settings.storeStatus === "paused") return false;
  if (settings.storeStatus === "open") return true;
  const key = getTodayDayKey();
  const slot = settings.hours?.[key];
  if (!slot || !slot.open) return false;
  const now = new Date();
  const cur = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return cur >= slot.start && cur <= slot.end;
}

function initVendorSettingsPage() {
  if (!document.body.hasAttribute("data-vendor-settings-page")) return;

  const form = document.getElementById("vendor-settings-form");
  const hoursList = document.getElementById("business-hours-list");
  const bankList = document.getElementById("bank-accounts-list");
  const bankEmpty = document.getElementById("bank-accounts-empty");
  const bankCount = document.getElementById("bank-accounts-count");
  const toastEl = document.getElementById("settings-status-toast");
  const unsavedDot = document.getElementById("settings-unsaved-dot");
  const saveHint = document.getElementById("settings-save-hint");

  const bankDialog = document.getElementById("bank-account-dialog");
  const bankForm = document.getElementById("bank-account-form");
  const bankDialogTitle = document.getElementById("bank-dialog-title");
  const bankEditId = document.getElementById("bank-edit-id");
  const bankNameInput = document.getElementById("bank-form-name");
  const bankHolderInput = document.getElementById("bank-form-holder");
  const bankNumberInput = document.getElementById("bank-form-number");
  const bankRoutingInput = document.getElementById("bank-form-routing");
  const bankPrimaryInput = document.getElementById("bank-form-primary");

  if (!form) return;

  let settings = loadVendorSettings();
  let dirty = false;

  const setVal = (id, value) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(value);
    else el.value = value ?? "";
  };

  const getVal = (id, fallback = "") => {
    const el = document.getElementById(id);
    if (!el) return fallback;
    if (el.type === "checkbox") return el.checked;
    return el.value;
  };

  function markDirty(nextDirty) {
    dirty = nextDirty;
    if (unsavedDot) unsavedDot.hidden = !dirty;
    if (saveHint) saveHint.textContent = dirty ? "Unsaved changes — click Save Settings" : "All changes saved locally";
  }

  function updateSnapshot() {
    const openNow = isStoreCurrentlyOpen(settings);
    const subtitle = document.getElementById("settings-store-subtitle");
    const headerPill = document.getElementById("settings-header-status");
    const badge = document.getElementById("settings-snapshot-badge");
    const sumHours = document.getElementById("settings-summary-hours");
    const sumDelivery = document.getElementById("settings-summary-delivery");
    const sumPayments = document.getElementById("settings-summary-payments");
    const sumBanks = document.getElementById("settings-summary-banks");

    if (subtitle) subtitle.textContent = settings.storeName || "Your Store";
    if (headerPill) {
      headerPill.innerHTML = `<i aria-hidden="true"></i>${openNow ? "Open" : "Closed"}`;
      headerPill.dataset.closed = String(!openNow);
    }
    if (badge) {
      badge.dataset.tone = openNow ? "service" : "warning";
      badge.textContent = openNow ? "Accepting Orders" : settings.storeStatus === "paused" ? "Paused" : "Closed Now";
    }
    if (sumHours) sumHours.textContent = getTodayHoursText(settings);
    if (sumDelivery) sumDelivery.textContent = settings.enableDelivery ? (settings.deliveryTime || "Delivery enabled") : (settings.enablePickup ? "Pickup only" : "Services only");
    if (sumPayments) {
      const methods = [];
      if (settings.payTransfer) methods.push("Bank");
      if (settings.payCard) methods.push("Card");
      if (settings.payCash) methods.push("Cash");
      sumPayments.textContent = methods.length ? methods.join(", ") : "None enabled";
    }
    if (sumBanks) {
      const count = settings.bankAccounts.length;
      sumBanks.textContent = `${count} account${count === 1 ? "" : "s"}`;
    }
  }

  function renderHoursRows() {
    if (!hoursList) return;
    hoursList.replaceChildren(
      ...WEEK_DAYS.map(({ key, label }) => {
        const slot = settings.hours[key] || { open: false, start: "09:00", end: "18:00" };
        const row = document.createElement("div");
        row.className = "hours-row";
        row.dataset.dayKey = key;
        if (!slot.open) row.dataset.closed = "true";

        const toggleLabel = document.createElement("label");
        toggleLabel.className = "hours-day-toggle";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = slot.open;
        checkbox.dataset.hoursField = "open";
        const dayText = document.createElement("strong");
        dayText.textContent = label;
        const statusChip = document.createElement("span");
        statusChip.className = "hours-status-chip";
        statusChip.textContent = slot.open ? "Open" : "Closed";
        toggleLabel.append(checkbox, dayText, statusChip);

        const times = document.createElement("div");
        times.className = "hours-times";
        const startInput = document.createElement("input");
        startInput.type = "time";
        startInput.className = "form-control hours-time-input";
        startInput.value = slot.start;
        startInput.disabled = !slot.open;
        startInput.dataset.hoursField = "start";
        startInput.setAttribute("aria-label", `${label} opening time`);

        const sep = document.createElement("span");
        sep.className = "hours-sep";
        sep.textContent = "to";

        const endInput = document.createElement("input");
        endInput.type = "time";
        endInput.className = "form-control hours-time-input";
        endInput.value = slot.end;
        endInput.disabled = !slot.open;
        endInput.dataset.hoursField = "end";
        endInput.setAttribute("aria-label", `${label} closing time`);

        times.append(startInput, sep, endInput);
        row.append(toggleLabel, times);
        return row;
      }),
    );
  }

  function renderBankAccounts() {
    if (!bankList) return;
    const accounts = settings.bankAccounts;
    if (bankCount) bankCount.textContent = `${accounts.length} account${accounts.length === 1 ? "" : "s"}`;
    if (bankEmpty) bankEmpty.hidden = accounts.length > 0;

    bankList.replaceChildren(
      ...accounts.map((acct) => {
        const card = document.createElement("article");
        card.className = "bank-account-card";
        card.dataset.bankId = acct.id;

        const info = document.createElement("div");
        info.className = "bank-account-info";
        const top = document.createElement("div");
        top.className = "bank-account-top";
        const name = document.createElement("strong");
        name.textContent = acct.bankName;
        top.append(name);
        if (acct.isPrimary) {
          const badge = document.createElement("span");
          badge.className = "item-type-badge";
          badge.dataset.tone = "service";
          badge.textContent = "Primary";
          top.append(badge);
        }
        const meta = document.createElement("p");
        meta.className = "bank-account-meta";
        meta.textContent = `${acct.accountName} · ${acct.accountNumber}${acct.routingCode ? ` · Routing ${acct.routingCode}` : ""}`;
        info.append(top, meta);

        const actions = document.createElement("div");
        actions.className = "bank-account-actions";
        if (!acct.isPrimary) {
          const primaryBtn = document.createElement("button");
          primaryBtn.type = "button";
          primaryBtn.className = "item-action-btn";
          primaryBtn.dataset.bankAction = "primary";
          primaryBtn.textContent = "Make Primary";
          actions.append(primaryBtn);
        }
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "item-action-btn";
        editBtn.dataset.bankAction = "edit";
        editBtn.textContent = "Edit";
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "item-delete-btn incoming-decline-btn";
        deleteBtn.dataset.bankAction = "delete";
        deleteBtn.textContent = "Remove";
        actions.append(editBtn, deleteBtn);

        card.append(info, actions);
        return card;
      }),
    );
  }

  function populateForm() {
    setVal("set-store-name", settings.storeName);
    setVal("set-store-status", settings.storeStatus);
    setVal("set-store-tagline", settings.tagline);
    setVal("set-store-whatsapp", settings.whatsapp);
    setVal("set-store-email", settings.email);
    setVal("set-store-address", settings.address);
    setVal("set-store-currency", settings.currency);
    setVal("set-store-timezone", settings.timezone);
    setVal("set-away-message", settings.awayMessage);
    setVal("set-enable-delivery", settings.enableDelivery);
    setVal("set-enable-pickup", settings.enablePickup);
    setVal("set-enable-services", settings.enableServices);
    setVal("set-delivery-time", settings.deliveryTime);
    setVal("set-pickup-time", settings.pickupTime);
    setVal("set-delivery-fee", settings.deliveryFee);
    setVal("set-free-delivery-min", settings.freeDeliveryMin);
    setVal("set-same-day-cutoff", settings.sameDayCutoff);
    setVal("set-delivery-areas", settings.deliveryAreas);
    setVal("set-pay-transfer", settings.payTransfer);
    setVal("set-pay-card", settings.payCard);
    setVal("set-pay-cash", settings.payCash);
    setVal("set-payment-link-url", settings.paymentLinkUrl);
    setVal("set-payment-instructions", settings.paymentInstructions);
    setVal("set-require-approval", settings.requireApproval);
    setVal("set-allow-backorders", settings.allowBackorders);
    setVal("set-min-order", settings.minOrderAmount);
    setVal("set-tax-rate", settings.taxRate);
    setVal("set-order-prefix", settings.orderPrefix);
    setVal("set-receipt-footer", settings.receiptFooter);
    setVal("set-order-link-greeting", settings.orderLinkGreeting);
    setVal("set-notify-orders", settings.notifyNewOrders);
    setVal("set-notify-payments", settings.notifyPayments);
    setVal("set-notify-low-stock", settings.notifyLowStock);

    renderHoursRows();
    renderBankAccounts();
    updateSnapshot();
    markDirty(false);
  }

  function syncFormIntoState() {
    settings.storeName = String(getVal("set-store-name", settings.storeName)).trim() || DEFAULT_VENDOR_SETTINGS.storeName;
    settings.storeStatus = String(getVal("set-store-status", "open"));
    settings.tagline = String(getVal("set-store-tagline", "")).trim();
    settings.whatsapp = String(getVal("set-store-whatsapp", "")).trim();
    settings.email = String(getVal("set-store-email", "")).trim();
    settings.address = String(getVal("set-store-address", "")).trim();
    settings.currency = String(getVal("set-store-currency", "USD"));
    settings.timezone = String(getVal("set-store-timezone", "America/New_York"));
    settings.awayMessage = String(getVal("set-away-message", "")).trim();
    settings.enableDelivery = Boolean(getVal("set-enable-delivery", true));
    settings.enablePickup = Boolean(getVal("set-enable-pickup", true));
    settings.enableServices = Boolean(getVal("set-enable-services", true));
    settings.deliveryTime = String(getVal("set-delivery-time", "")).trim();
    settings.pickupTime = String(getVal("set-pickup-time", "")).trim();
    settings.deliveryFee = Math.max(0, Number(getVal("set-delivery-fee", 0)) || 0);
    settings.freeDeliveryMin = Math.max(0, Number(getVal("set-free-delivery-min", 0)) || 0);
    settings.sameDayCutoff = String(getVal("set-same-day-cutoff", "16:00"));
    settings.deliveryAreas = String(getVal("set-delivery-areas", "")).trim();
    settings.payTransfer = Boolean(getVal("set-pay-transfer", true));
    settings.payCard = Boolean(getVal("set-pay-card", true));
    settings.payCash = Boolean(getVal("set-pay-cash", true));
    settings.paymentLinkUrl = String(getVal("set-payment-link-url", "")).trim();
    settings.paymentInstructions = String(getVal("set-payment-instructions", "")).trim();
    settings.requireApproval = Boolean(getVal("set-require-approval", true));
    settings.allowBackorders = Boolean(getVal("set-allow-backorders", false));
    settings.minOrderAmount = Math.max(0, Number(getVal("set-min-order", 0)) || 0);
    settings.taxRate = Math.min(50, Math.max(0, Number(getVal("set-tax-rate", 0)) || 0));
    settings.orderPrefix = (String(getVal("set-order-prefix", "ORD")).trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "ORD").slice(0, 10);
    settings.receiptFooter = String(getVal("set-receipt-footer", "")).trim();
    settings.orderLinkGreeting = String(getVal("set-order-link-greeting", "")).trim();
    settings.notifyNewOrders = Boolean(getVal("set-notify-orders", true));
    settings.notifyPayments = Boolean(getVal("set-notify-payments", true));
    settings.notifyLowStock = Boolean(getVal("set-notify-low-stock", true));
  }

  hoursList?.addEventListener("change", (event) => {
    const row = event.target.closest("[data-day-key]");
    if (!row) return;
    const key = row.dataset.dayKey;
    const field = event.target.dataset.hoursField;
    if (!key || !field || !settings.hours[key]) return;
    if (field === "open") {
      settings.hours[key].open = event.target.checked;
      renderHoursRows();
    } else {
      settings.hours[key][field] = event.target.value;
    }
    updateSnapshot();
    markDirty(true);
  });

  const copyMonHours = (keys) => {
    const mon = settings.hours.mon || { open: true, start: "09:00", end: "18:00" };
    keys.forEach((key) => {
      settings.hours[key] = { ...mon };
    });
    renderHoursRows();
    updateSnapshot();
    markDirty(true);
    showInlineToast(toastEl, "Copied Monday hours to selected days. Remember to save!");
  };

  document.getElementById("apply-mon-weekdays-btn")?.addEventListener("click", () => {
    copyMonHours(["tue", "wed", "thu", "fri"]);
  });

  document.getElementById("apply-mon-all-btn")?.addEventListener("click", () => {
    copyMonHours(["tue", "wed", "thu", "fri", "sat", "sun"]);
  });

  // Bank account dialog
  const openBankDialog = (acct = null) => {
    if (!bankDialog || !bankForm) return;
    if (bankDialogTitle) bankDialogTitle.textContent = acct ? "Edit Bank Account" : "Add Bank Account";
    if (bankEditId) bankEditId.value = acct ? acct.id : "";
    if (bankNameInput) bankNameInput.value = acct ? acct.bankName : "";
    if (bankHolderInput) bankHolderInput.value = acct ? acct.accountName : settings.storeName;
    if (bankNumberInput) bankNumberInput.value = acct ? acct.accountNumber : "";
    if (bankRoutingInput) bankRoutingInput.value = acct ? (acct.routingCode || "") : "";
    if (bankPrimaryInput) bankPrimaryInput.checked = acct ? Boolean(acct.isPrimary) : settings.bankAccounts.length === 0;
    bankDialog.showModal();
    bankNameInput?.focus();
  };

  document.getElementById("open-add-bank-btn")?.addEventListener("click", () => openBankDialog(null));
  [document.getElementById("close-bank-dialog"), document.getElementById("cancel-bank-dialog")].forEach((btn) => {
    btn?.addEventListener("click", () => bankDialog?.close());
  });

  bankForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!bankForm.reportValidity()) return;
    const editingId = bankEditId?.value || "";
    const nextAcct = {
      id: editingId || `bank-${Date.now()}`,
      bankName: bankNameInput?.value.trim() || "",
      accountName: bankHolderInput?.value.trim() || settings.storeName,
      accountNumber: bankNumberInput?.value.trim() || "",
      routingCode: bankRoutingInput?.value.trim() || "",
      isPrimary: Boolean(bankPrimaryInput?.checked),
    };
    if (nextAcct.isPrimary) {
      settings.bankAccounts = settings.bankAccounts.map((acct) => ({ ...acct, isPrimary: false }));
    }
    if (editingId) {
      settings.bankAccounts = settings.bankAccounts.map((acct) => (acct.id === editingId ? nextAcct : acct));
    } else {
      settings.bankAccounts = [...settings.bankAccounts, nextAcct];
    }
    if (settings.bankAccounts.length && !settings.bankAccounts.some((acct) => acct.isPrimary)) {
      settings.bankAccounts[0].isPrimary = true;
    }
    saveVendorSettings(settings);
    renderBankAccounts();
    updateSnapshot();
    bankDialog?.close();
    showInlineToast(toastEl, editingId ? `Updated ${nextAcct.bankName}.` : `Added ${nextAcct.bankName} to payment options.`);
  });

  bankList?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-bank-action]");
    if (!btn) return;
    const card = btn.closest("[data-bank-id]");
    const id = card?.dataset.bankId;
    const acct = settings.bankAccounts.find((item) => item.id === id);
    if (!acct) return;
    const action = btn.dataset.bankAction;
    if (action === "edit") {
      openBankDialog(acct);
    } else if (action === "primary") {
      settings.bankAccounts = settings.bankAccounts.map((item) => ({ ...item, isPrimary: item.id === id }));
      saveVendorSettings(settings);
      renderBankAccounts();
      showInlineToast(toastEl, `${acct.bankName} is now your primary transfer account.`);
    } else if (action === "delete") {
      if (!window.confirm(`Remove ${acct.bankName} (${acct.accountNumber})?`)) return;
      settings.bankAccounts = settings.bankAccounts.filter((item) => item.id !== id);
      if (settings.bankAccounts.length && !settings.bankAccounts.some((item) => item.isPrimary)) {
        settings.bankAccounts[0].isPrimary = true;
      }
      saveVendorSettings(settings);
      renderBankAccounts();
      updateSnapshot();
      showInlineToast(toastEl, `Removed ${acct.bankName}.`);
    }
  });

  // Track edits inside form
  form.addEventListener("input", (event) => {
    if (event.target.closest("#business-hours-list")) return;
    syncFormIntoState();
    updateSnapshot();
    markDirty(true);
  });

  form.addEventListener("change", (event) => {
    if (event.target.closest("#business-hours-list")) return;
    syncFormIntoState();
    updateSnapshot();
    markDirty(true);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    syncFormIntoState();
    saveVendorSettings(settings);
    updateSnapshot();
    markDirty(false);
    showInlineToast(toastEl, "Store settings saved! Your order catalog and payment page are now up to date.");
  });

  document.getElementById("reset-settings-btn")?.addEventListener("click", () => {
    if (!window.confirm("Reset all store settings back to defaults?")) return;
    settings = cloneDefaultVendorSettings();
    saveVendorSettings(settings);
    populateForm();
    showInlineToast(toastEl, "Store settings reset to defaults.");
  });

  // Section jump active state
  const jumpPills = Array.from(document.querySelectorAll(".settings-jump-pill"));
  jumpPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      jumpPills.forEach((p) => p.setAttribute("aria-pressed", String(p === pill)));
    });
  });

  window.addEventListener("storage", (event) => {
    if (event.key === VENDOR_SETTINGS_STORAGE_KEY && !dirty) {
      settings = loadVendorSettings();
      populateForm();
    }
  });

  populateForm();
}

function nextCustomerOrderId(orders) {
  const settings = loadVendorSettings();
  const prefix = (settings.orderPrefix || "ORD").trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "ORD";
  const maxNum = orders.reduce((max, order) => {
    const num = Number(String(order.id || "").replace(/\D/g, "")) || 3040;
    return Math.max(max, num);
  }, 3041);
  return `${prefix}-${maxNum + 1}`;
}

function syncVendorShellFromSettings() {
  if (!document.body.classList.contains("vendor-page")) return;
  if (document.body.hasAttribute("data-storefront-page")) return;
  if (document.body.hasAttribute("data-vendor-settings-page")) return;

  const apply = () => {
    const settings = loadVendorSettings();
    const openNow = isStoreCurrentlyOpen(settings);

    document.querySelectorAll(".app-header .vendor-online-pill").forEach((pill) => {
      pill.innerHTML = `<i aria-hidden="true"></i>${openNow ? "Online" : "Closed"}`;
      pill.dataset.closed = String(!openNow);
    });

    document.querySelectorAll(".vendor-page-sub").forEach((sub) => {
      sub.querySelectorAll("strong").forEach((el) => {
        if (el.textContent?.trim() === "Northstar Studio LLC" || el.dataset.syncedStoreName === "true") {
          el.textContent = settings.storeName;
          el.dataset.syncedStoreName = "true";
        }
      });
    });

    document.querySelectorAll(".receipt-topbar-sub").forEach((el) => {
      if (el.textContent?.includes("Northstar Studio LLC")) {
        el.innerHTML = el.innerHTML.replace("Northstar Studio LLC", "");
        const span = document.createElement("span");
        span.textContent = settings.storeName;
        el.prepend(span);
      }
    });
  };

  apply();
  window.addEventListener("storage", (event) => {
    if (event.key === VENDOR_SETTINGS_STORAGE_KEY) apply();
  });
}

function formatOrderTimestamp(date = new Date()) {
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `Today, ${time}`;
}

function buildOrderLinkWhatsAppUrl(orderUrl) {
  const settings = loadVendorSettings();
  const greeting = settings.orderLinkGreeting || "Hi! Browse our available products and services and place your order here:";
  const msg = [
    `*${settings.storeName} — Order Link*`,
    "",
    greeting,
    orderUrl,
    "",
    settings.deliveryTime ? `Delivery ETA: ${settings.deliveryTime}` : "",
    "Once we accept your order, we'll send your payment details link right away.",
  ].filter(Boolean).join("\n");
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

function buildPaymentLinkWhatsAppUrl(order, payUrl) {
  const digits = String(order.customerPhone || "").replace(/\D/g, "");
  const lines = (order.items || []).map((item) => `• ${item.name} ×${item.qty} — ${formatMoney(item.lineTotal)}`).join("\n");
  const msg = [
    "*Northstar Studio LLC — Order Accepted*",
    `Order: #${order.id}`,
    `Customer: ${order.customerName}`,
    "",
    "Selected Items:",
    lines,
    "",
    `*Total Due: ${formatMoney(order.total)}*`,
    "",
    "View your payment details & bank transfer info here:",
    payUrl,
    "",
    "Thank you for your order!",
  ].join("\n");
  const base = digits ? `https://wa.me/${digits}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(msg)}`;
}

function showInlineToast(el, message) {
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  if (el._hideTimer) clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => {
    el.hidden = true;
  }, 3800);
}

async function copyTextWithFeedback(text, button, defaultLabel = "Copy") {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    try {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.append(temp);
      temp.select();
      ok = document.execCommand("copy");
      temp.remove();
    } catch {
      ok = false;
    }
  }
  if (button && ok) {
    button.textContent = "Copied!";
    setTimeout(() => {
      button.textContent = defaultLabel;
    }, 1600);
  }
  return ok;
}

function initOrderStorefrontPage() {
  if (document.body.dataset.storefrontPage !== "order") return;

  const grid = document.getElementById("storefront-catalog-grid");
  const emptyState = document.getElementById("storefront-empty-state");
  const filterBar = document.getElementById("storefront-filter-bar");
  const searchInput = document.getElementById("storefront-search");
  const searchForm = document.getElementById("storefront-search-form");
  const resultCount = document.getElementById("storefront-result-count");
  const availableCountEl = document.getElementById("storefront-available-count");
  const toastEl = document.getElementById("order-page-toast");

  const headerCartCount = document.getElementById("header-cart-count");
  const sidebarCartCount = document.getElementById("sidebar-cart-count");
  const sidebarCartLines = document.getElementById("sidebar-cart-lines");
  const sidebarSubtotal = document.getElementById("sidebar-cart-subtotal");
  const sidebarTotal = document.getElementById("sidebar-cart-total");
  const sidebarReviewBtn = document.getElementById("sidebar-review-btn");

  const mobileBar = document.getElementById("storefront-mobile-bar");
  const mobileBarCount = document.getElementById("mobile-bar-count");
  const mobileBarTotal = document.getElementById("mobile-bar-total");
  const mobileReviewBtn = document.getElementById("mobile-review-btn");
  const openCartHeaderBtn = document.getElementById("open-cart-header-btn");

  const dialog = document.getElementById("order-checkout-dialog");
  const closeDialogBtn = document.getElementById("close-order-checkout");
  const cancelDialogBtn = document.getElementById("cancel-order-checkout");
  const clearCartBtn = document.getElementById("clear-order-cart-btn");
  const dialogCartCount = document.getElementById("dialog-cart-count");
  const dialogCartLines = document.getElementById("dialog-cart-lines");
  const dialogCartTotal = document.getElementById("dialog-cart-total");
  const orderForm = document.getElementById("customer-order-form");

  const workspace = document.getElementById("storefront-workspace");
  const confirmation = document.getElementById("order-confirmation");
  const confirmOrderId = document.getElementById("confirm-order-id");
  const confirmPhone = document.getElementById("confirm-customer-phone");
  const confirmLines = document.getElementById("confirm-order-lines");
  const confirmTotal = document.getElementById("confirm-order-total");
  const confirmPayLink = document.getElementById("confirm-pay-page-link");
  const startNewOrderBtn = document.getElementById("start-new-order-btn");

  if (!grid) return;

  const categoryNames = (() => {
    const list = typeof loadVendorCategories === "function" ? loadVendorCategories() : DEFAULT_VENDOR_CATEGORIES;
    return new Map(list.map((cat) => [cat.id, cat.name]));
  })();
  const getCategoryName = (id) => categoryNames.get(id) || VENDOR_FALLBACK_CATEGORY.name;

  const cart = new Map();
  let activeFilter = "all";
  let searchQuery = "";

  const settings = loadVendorSettings();
  const openNow = isStoreCurrentlyOpen(settings);
  const brandNameEl = document.querySelector(".storefront-brand-name");
  if (brandNameEl) brandNameEl.textContent = settings.storeName;
  document.querySelectorAll("[data-store-name]").forEach((el) => {
    el.textContent = settings.storeName;
  });
  const headerPill = document.querySelector(".storefront-header .vendor-online-pill");
  if (headerPill) {
    headerPill.innerHTML = `<i aria-hidden="true"></i>${openNow ? "Accepting Orders" : "Currently Closed"}`;
    headerPill.dataset.closed = String(!openNow);
  }

  // Render full Store Hours & Delivery info panel
  const hoursListEl = document.getElementById("storefront-hours-list");
  if (hoursListEl) {
    hoursListEl.replaceChildren(
      ...WEEK_DAYS.map(({ key, short }) => {
        const slot = settings.hours?.[key];
        const li = document.createElement("li");
        const dayEl = document.createElement("span");
        dayEl.textContent = short;
        const timeEl = document.createElement("strong");
        timeEl.textContent = slot && slot.open ? `${formatTime12h(slot.start)} – ${formatTime12h(slot.end)}` : "Closed";
        li.append(dayEl, timeEl);
        return li;
      }),
    );
  }
  const deliveryInfoEl = document.getElementById("storefront-delivery-info");
  if (deliveryInfoEl) {
    if (settings.enableDelivery) {
      const feeText = settings.deliveryFee > 0 ? ` · Fee: ${formatMoney(settings.deliveryFee)}` : " · Free delivery";
      const freeOver = settings.freeDeliveryMin > 0 ? ` (free over ${formatMoney(settings.freeDeliveryMin)})` : "";
      deliveryInfoEl.textContent = `Delivery: ${settings.deliveryTime || "Available"}${feeText}${freeOver}`;
    } else {
      deliveryInfoEl.textContent = "Delivery: Unavailable (Pickup / services only)";
    }
  }
  const pickupInfoEl = document.getElementById("storefront-pickup-info");
  if (pickupInfoEl) {
    pickupInfoEl.textContent = settings.enablePickup
      ? `Pickup: ${settings.pickupTime || "Available during store hours"}`
      : "Pickup: Currently unavailable";
  }
  const addressInfoEl = document.getElementById("storefront-address-info");
  if (addressInfoEl && settings.address) {
    addressInfoEl.textContent = `Address: ${settings.address}`;
    addressInfoEl.hidden = false;
  }
  const minOrderInfoEl = document.getElementById("storefront-min-order-info");
  if (minOrderInfoEl && settings.minOrderAmount > 0) {
    minOrderInfoEl.textContent = `Minimum order: ${formatMoney(settings.minOrderAmount)}`;
    minOrderInfoEl.hidden = false;
  }

  const metaPills = document.querySelector(".storefront-meta-pills");
  if (metaPills) {
    const chips = [];
    const availChip = document.createElement("span");
    availChip.className = "storefront-meta-chip";
    availChip.id = "storefront-available-count";
    chips.push(availChip);

    const hoursChip = document.createElement("span");
    hoursChip.className = "storefront-meta-chip";
    hoursChip.textContent = getTodayHoursText(settings);
    chips.push(hoursChip);

    if (settings.enableDelivery && settings.deliveryTime) {
      const delChip = document.createElement("span");
      delChip.className = "storefront-meta-chip";
      delChip.textContent = `Delivery: ${settings.deliveryTime}`;
      chips.push(delChip);
    } else if (settings.enablePickup && settings.pickupTime) {
      const pickChip = document.createElement("span");
      pickChip.className = "storefront-meta-chip";
      pickChip.textContent = `Pickup: ${settings.pickupTime}`;
      chips.push(pickChip);
    }
    if (!openNow && settings.awayMessage) {
      showInlineToast(toastEl, settings.awayMessage);
    }
    metaPills.replaceChildren(...chips);
  }

  const catalogSource = settings.enableServices
    ? SALE_CATALOG
    : SALE_CATALOG.filter((item) => item.type === "product");
  const availableItemsTotal = catalogSource.filter((item) => settings.allowBackorders || item.type !== "product" || item.stock > 0).length;
  const liveAvailableEl = document.getElementById("storefront-available-count") || availableCountEl;
  if (liveAvailableEl) liveAvailableEl.textContent = `${availableItemsTotal} item${availableItemsTotal === 1 ? "" : "s"} available`;

  // Append dynamic category filter pills beyond the base type filters
  if (filterBar) {
    if (!settings.enableServices) {
      filterBar.querySelectorAll('[data-store-filter="service"], [data-store-filter="subscription"]').forEach((el) => {
        el.hidden = true;
      });
    }
    const categoryIds = Array.from(new Set(catalogSource.map((item) => item.categoryId)));
    categoryIds.forEach((catId) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill";
      btn.dataset.storeFilter = `cat:${catId}`;
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = getCategoryName(catId);
      filterBar.append(btn);
    });
  }

  function getFilteredItems() {
    const q = searchQuery.trim().toLowerCase();
    return catalogSource.filter((item) => {
      if (activeFilter.startsWith("cat:")) {
        if (item.categoryId !== activeFilter.slice(4)) return false;
      } else if (activeFilter !== "all" && item.type !== activeFilter) {
        return false;
      }
      if (!q) return true;
      const meta = STOREFRONT_ORDER_META[item.sku]?.desc || "";
      const haystack = `${item.name} ${item.sku} ${getCategoryName(item.categoryId)} ${meta}`.toLowerCase();
      return haystack.includes(q);
    });
  }

  function getCartSummary() {
    const items = [];
    let units = 0;
    let subtotal = 0;
    catalogSource.forEach((item) => {
      const qty = cart.get(item.sku) || 0;
      if (qty <= 0) return;
      const lineTotal = item.price * qty;
      units += qty;
      subtotal += lineTotal;
      items.push({
        sku: item.sku,
        name: item.name,
        type: item.type,
        unit: item.unit || "",
        qty,
        unitPrice: item.price,
        lineTotal,
      });
    });
    const taxRate = Number(settings.taxRate) || 0;
    const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100;
    return { items, units, subtotal, taxRate, tax, total: subtotal + tax };
  }

  function setItemQty(sku, nextQty) {
    const item = catalogSource.find((entry) => entry.sku === sku);
    if (!item) return;
    const max = item.type === "product" && !settings.allowBackorders ? item.stock : Infinity;
    const clamped = Math.max(0, Math.min(nextQty, max));
    if (clamped <= 0) cart.delete(sku);
    else cart.set(sku, clamped);
    renderCatalog();
    renderCartViews();
  }

  function renderCatalog() {
    const items = getFilteredItems();
    grid.replaceChildren();
    if (resultCount) resultCount.textContent = `${items.length} item${items.length === 1 ? "" : "s"}`;
    if (emptyState) emptyState.hidden = items.length > 0;

    items.forEach((item) => {
      const isProduct = item.type === "product";
      const outOfStock = isProduct && item.stock <= 0;
      const allowPreorder = outOfStock && settings.allowBackorders;
      const lowStock = isProduct && item.stock > 0 && item.stock <= item.reorder;
      const qty = cart.get(item.sku) || 0;
      const maxed = isProduct && !settings.allowBackorders && qty >= item.stock;

      const card = document.createElement("article");
      card.className = "item-card storefront-item-card";
      if (qty > 0) card.dataset.selected = "true";
      if (outOfStock && !allowPreorder) card.dataset.outOfStock = "true";

      const top = document.createElement("div");
      top.className = "item-card-top";

      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      if (allowPreorder) {
        badge.dataset.tone = "warning";
        badge.textContent = "Pre-order";
      } else if (outOfStock) {
        badge.dataset.tone = "danger";
        badge.textContent = "Out of Stock";
      } else if (lowStock) {
        badge.dataset.tone = "warning";
        badge.textContent = `Low Stock (${item.stock})`;
      } else if (item.type === "service") {
        badge.dataset.tone = "service";
        badge.textContent = "Service";
      } else if (item.type === "subscription") {
        badge.dataset.tone = "gold";
        badge.textContent = "Subscription";
      } else {
        badge.textContent = "In Stock";
      }

      const sku = document.createElement("span");
      sku.className = "item-sku";
      sku.textContent = item.sku;
      top.append(badge, sku);

      const meta = document.createElement("div");
      meta.className = "item-meta";

      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = item.name;

      const catLabel = document.createElement("span");
      catLabel.className = "item-category-label";
      catLabel.textContent = getCategoryName(item.categoryId);

      const detail = document.createElement("p");
      detail.className = "item-detail";
      detail.textContent = STOREFRONT_ORDER_META[item.sku]?.desc || (isProduct ? `${item.stock} units available` : "Available to order");

      meta.append(title, catLabel, detail);

      const footer = document.createElement("div");
      footer.className = "item-footer storefront-item-footer";

      const priceWrap = document.createElement("div");
      priceWrap.className = "storefront-price-wrap";
      const price = document.createElement("span");
      price.className = "item-price";
      price.textContent = formatMoney(item.price);
      if (item.unit) {
        const unit = document.createElement("span");
        unit.className = "item-price-unit";
        unit.textContent = ` ${item.unit}`;
        price.append(unit);
      }
      priceWrap.append(price);

      const actionWrap = document.createElement("div");
      if (outOfStock && !allowPreorder) {
        const disabledBtn = document.createElement("button");
        disabledBtn.type = "button";
        disabledBtn.className = "item-action-btn";
        disabledBtn.disabled = true;
        disabledBtn.textContent = "Unavailable";
        actionWrap.append(disabledBtn);
      } else if (qty > 0) {
        const stepper = document.createElement("div");
        stepper.className = "stock-stepper storefront-stepper";
        const dec = document.createElement("button");
        dec.type = "button";
        dec.className = "stepper-btn";
        dec.textContent = "−";
        dec.setAttribute("aria-label", `Decrease quantity of ${item.name}`);
        dec.addEventListener("click", () => setItemQty(item.sku, qty - 1));

        const count = document.createElement("span");
        count.className = "stepper-count";
        count.textContent = String(qty);

        const inc = document.createElement("button");
        inc.type = "button";
        inc.className = "stepper-btn";
        inc.textContent = "+";
        inc.disabled = maxed;
        inc.setAttribute("aria-label", `Increase quantity of ${item.name}`);
        inc.addEventListener("click", () => setItemQty(item.sku, qty + 1));

        stepper.append(dec, count, inc);
        actionWrap.append(stepper);
      } else {
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "storefront-add-btn";
        addBtn.textContent = "+ Add";
        addBtn.setAttribute("aria-label", `Add ${item.name} to order`);
        addBtn.addEventListener("click", () => setItemQty(item.sku, 1));
        actionWrap.append(addBtn);
      }

      footer.append(priceWrap, actionWrap);
      card.append(top, meta, footer);
      grid.append(card);
    });
  }

  function buildSummaryLine(item) {
    const row = document.createElement("div");
    row.className = "storefront-summary-line";

    const info = document.createElement("div");
    info.className = "storefront-summary-line-info";
    const name = document.createElement("span");
    name.className = "storefront-summary-line-name";
    name.textContent = item.name;
    const sub = document.createElement("span");
    sub.className = "storefront-summary-line-sub";
    sub.textContent = `${formatMoney(item.unitPrice)}${item.unit} × ${item.qty}`;
    info.append(name, sub);

    const right = document.createElement("div");
    right.className = "storefront-summary-line-right";
    const amount = document.createElement("strong");
    amount.textContent = formatMoney(item.lineTotal);
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "storefront-remove-btn";
    removeBtn.textContent = "×";
    removeBtn.setAttribute("aria-label", `Remove ${item.name}`);
    removeBtn.addEventListener("click", () => setItemQty(item.sku, 0));
    right.append(amount, removeBtn);

    row.append(info, right);
    return row;
  }

  function renderCartViews() {
    const summary = getCartSummary();
    const countText = `${summary.units} item${summary.units === 1 ? "" : "s"}`;
    const moneyText = formatMoney(summary.total);

    if (headerCartCount) headerCartCount.textContent = String(summary.units);
    if (sidebarCartCount) sidebarCartCount.textContent = countText;
    if (sidebarSubtotal) sidebarSubtotal.textContent = formatMoney(summary.subtotal);
    const sidebarTaxRow = document.getElementById("sidebar-tax-row");
    const sidebarTaxLabel = document.getElementById("sidebar-tax-label");
    const sidebarTax = document.getElementById("sidebar-cart-tax");
    if (sidebarTaxRow) sidebarTaxRow.hidden = summary.taxRate <= 0;
    if (sidebarTaxLabel) sidebarTaxLabel.textContent = `Tax / VAT (${summary.taxRate}%)`;
    if (sidebarTax) sidebarTax.textContent = formatMoney(summary.tax);
    if (sidebarTotal) sidebarTotal.textContent = moneyText;
    if (sidebarReviewBtn) sidebarReviewBtn.disabled = summary.units === 0;

    if (mobileBar) mobileBar.hidden = summary.units === 0 || (confirmation && !confirmation.hidden);
    if (mobileBarCount) mobileBarCount.textContent = countText;
    if (mobileBarTotal) mobileBarTotal.textContent = moneyText;

    if (dialogCartCount) dialogCartCount.textContent = String(summary.units);
    if (dialogCartTotal) dialogCartTotal.textContent = moneyText;

    if (sidebarCartLines) {
      if (summary.items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "storefront-cart-empty";
        empty.innerHTML = "Tap <strong>Add</strong> on any product or service to start your order.";
        sidebarCartLines.replaceChildren(empty);
      } else {
        sidebarCartLines.replaceChildren(...summary.items.map(buildSummaryLine));
      }
    }

    if (dialogCartLines) {
      if (summary.items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "storefront-cart-empty";
        empty.textContent = "No items selected.";
        dialogCartLines.replaceChildren(empty);
      } else {
        dialogCartLines.replaceChildren(...summary.items.map(buildSummaryLine));
      }
    }
  }

  function openCheckout() {
    const summary = getCartSummary();
    if (summary.units === 0) {
      showInlineToast(toastEl, "Select at least one product or service first.");
      return;
    }
    if (settings.minOrderAmount > 0 && summary.subtotal < settings.minOrderAmount) {
      showInlineToast(toastEl, `Minimum order amount is ${formatMoney(settings.minOrderAmount)}. Add ${formatMoney(settings.minOrderAmount - summary.subtotal)} more.`);
      return;
    }
    renderCartViews();
    dialog?.showModal();
  }

  filterBar?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-store-filter]");
    if (!btn) return;
    activeFilter = btn.dataset.storeFilter || "all";
    filterBar.querySelectorAll("[data-store-filter]").forEach((pill) => {
      pill.setAttribute("aria-pressed", String(pill === btn));
    });
    renderCatalog();
  });

  searchInput?.addEventListener("input", () => {
    searchQuery = searchInput.value;
    renderCatalog();
  });

  searchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    renderCatalog();
  });

  [sidebarReviewBtn, mobileReviewBtn, openCartHeaderBtn].forEach((btn) => btn?.addEventListener("click", openCheckout));
  [closeDialogBtn, cancelDialogBtn].forEach((btn) => btn?.addEventListener("click", () => dialog?.close()));

  clearCartBtn?.addEventListener("click", () => {
    cart.clear();
    renderCatalog();
    renderCartViews();
    dialog?.close();
  });

  orderForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!orderForm.reportValidity()) return;
    const summary = getCartSummary();
    if (summary.units === 0) {
      dialog?.close();
      return;
    }

    const name = document.getElementById("order-customer-name")?.value.trim() || "";
    const phone = document.getElementById("order-customer-phone")?.value.trim() || "";
    const email = document.getElementById("order-customer-email")?.value.trim() || "";
    const notes = document.getElementById("order-customer-notes")?.value.trim() || "";

    const orders = loadCustomerOrders();
    const orderId = nextCustomerOrderId(orders);
    const newOrder = {
      id: orderId,
      createdAt: formatOrderTimestamp(),
      status: "pending_approval",
      customerName: name,
      customerPhone: phone,
      customerEmail: email,
      notes,
      paymentRef: "",
      items: summary.items,
      subtotal: summary.subtotal,
      discount: 0,
      tax: summary.tax,
      total: summary.total,
    };

    saveCustomerOrders([newOrder, ...orders]);
    cart.clear();
    orderForm.reset();
    dialog?.close();

    if (confirmOrderId) confirmOrderId.textContent = `#${orderId}`;
    if (confirmPhone) confirmPhone.textContent = phone || "WhatsApp";
    if (confirmTotal) confirmTotal.textContent = formatMoney(newOrder.total);
    if (confirmPayLink) confirmPayLink.href = `pay.html?order=${encodeURIComponent(orderId)}`;
    if (confirmLines) {
      confirmLines.replaceChildren(
        ...newOrder.items.map((item) => {
          const row = document.createElement("div");
          row.className = "receipt-line";
          const left = document.createElement("span");
          left.textContent = `${item.name} ×${item.qty}`;
          const right = document.createElement("span");
          right.className = "receipt-line-price";
          right.textContent = formatMoney(item.lineTotal);
          row.append(left, right);
          return row;
        }),
      );
    }

    if (workspace) workspace.hidden = true;
    if (confirmation) confirmation.hidden = false;
    renderCatalog();
    renderCartViews();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  startNewOrderBtn?.addEventListener("click", () => {
    if (confirmation) confirmation.hidden = true;
    if (workspace) workspace.hidden = false;
    renderCartViews();
  });

  renderCatalog();
  renderCartViews();
}

function initVendorOrderLinkAndIncoming() {
  const linkInput = document.getElementById("vendor-order-link-input");
  const copyLinkBtn = document.getElementById("copy-order-link-btn");
  const shareWaLink = document.getElementById("share-order-link-wa");
  const incomingList = document.getElementById("incoming-orders-list");
  if (!linkInput && !incomingList) return;

  const toastEl = document.getElementById("sale-status-toast");
  const orderUrl = getPageAbsoluteUrl("order.html");
  if (linkInput) linkInput.value = orderUrl;
  if (shareWaLink) shareWaLink.href = buildOrderLinkWhatsAppUrl(orderUrl);

  copyLinkBtn?.addEventListener("click", async () => {
    const copied = await copyTextWithFeedback(orderUrl, copyLinkBtn, "Copy Link");
    if (copied) showInlineToast(toastEl, "Customer order link copied! Send it to any customer so they can select items.");
  });

  if (!incomingList) return;

  const countEl = document.getElementById("incoming-orders-count");
  const pendingPill = document.getElementById("pending-orders-pill");
  const emptyState = document.getElementById("incoming-orders-empty");
  const filterBtns = Array.from(document.querySelectorAll("[data-incoming-filter]"));
  const salesList = document.getElementById("sales-list");

  let activeFilter = "all";

  function appendOrderToSalesList(order) {
    if (!salesList) return;
    const inv = `#${order.id}`;
    if (salesList.querySelector(`[data-inv="${inv}"]`)) return;

    const summaryText = (order.items || []).map((item) => `${item.name} ×${item.qty}`).join(", ");
    const receiptItems = (order.items || []).map((item) => ({
      name: item.name,
      qty: item.qty,
      subtotal: formatMoney(item.lineTotal),
    }));

    const card = document.createElement("article");
    card.className = "sale-record-card";
    card.dataset.category = "paid";
    card.dataset.saleCard = "";
    card.dataset.inv = inv;
    card.dataset.date = order.createdAt || "Today";
    card.dataset.customer = order.customerName;
    card.dataset.phone = String(order.customerPhone || "").replace(/\D/g, "");
    card.dataset.total = formatMoney(order.total);
    card.dataset.items = JSON.stringify(receiptItems);

    const top = document.createElement("div");
    top.className = "sale-record-top";
    const badge = document.createElement("span");
    badge.className = "item-type-badge";
    badge.dataset.tone = "service";
    badge.dataset.saleBadge = "";
    badge.textContent = "Paid • Order Link";
    const sku = document.createElement("span");
    sku.className = "item-sku";
    sku.textContent = `${inv} • ${order.createdAt || "Today"}`;
    top.append(badge, sku);

    const meta = document.createElement("div");
    meta.className = "item-meta";
    const title = document.createElement("h3");
    title.className = "item-title";
    title.textContent = order.customerName;
    const detail = document.createElement("p");
    detail.className = "item-detail";
    detail.textContent = summaryText;
    meta.append(title, detail);

    const actions = document.createElement("div");
    actions.className = "sale-record-actions";
    const price = document.createElement("span");
    price.className = "item-price";
    price.textContent = formatMoney(order.total);
    const btnGroup = document.createElement("div");
    btnGroup.className = "sale-btn-group";
    const receiptBtn = document.createElement("button");
    receiptBtn.type = "button";
    receiptBtn.className = "item-action-btn";
    receiptBtn.dataset.viewReceipt = "";
    receiptBtn.textContent = "Receipt";
    const waLink = document.createElement("a");
    waLink.className = "whatsapp-btn";
    waLink.target = "_blank";
    waLink.rel = "noopener";
    waLink.textContent = "Send on WhatsApp";
    waLink.href = buildWhatsAppUrl(order.customerPhone, order.customerName, inv, "Paid (Order Link)", receiptItems, formatMoney(order.total), false);
    btnGroup.append(receiptBtn, waLink);
    actions.append(price, btnGroup);

    card.append(top, meta, actions);
    salesList.prepend(card);
    document.dispatchEvent(new CustomEvent("pb:sales-updated"));
  }

  function renderIncomingOrders() {
    const orders = loadCustomerOrders();
    const pendingCount = orders.filter((order) => order.status === "pending_approval").length;
    if (pendingPill) {
      pendingPill.textContent = pendingCount === 0 ? "No pending approvals" : `${pendingCount} pending approval`;
      pendingPill.dataset.tone = pendingCount > 0 ? "warning" : "service";
    }
    if (countEl) countEl.textContent = `${orders.length} order${orders.length === 1 ? "" : "s"}`;

    const visible = orders.filter((order) => activeFilter === "all" || order.status === activeFilter);
    incomingList.replaceChildren();
    if (emptyState) emptyState.hidden = visible.length > 0;

    visible.forEach((order) => {
      const info = ORDER_STATUS_INFO[order.status] || ORDER_STATUS_INFO.pending_approval;
      const payUrl = getPageAbsoluteUrl(`pay.html?order=${encodeURIComponent(order.id)}`);

      const card = document.createElement("article");
      card.className = "sale-record-card incoming-order-card";
      card.dataset.orderId = order.id;

      const top = document.createElement("div");
      top.className = "sale-record-top";
      const badge = document.createElement("span");
      badge.className = "item-type-badge";
      badge.dataset.tone = info.tone;
      badge.textContent = info.label;
      const metaRight = document.createElement("span");
      metaRight.className = "item-sku";
      metaRight.textContent = `#${order.id} • ${order.createdAt || "Today"}`;
      top.append(badge, metaRight);

      const meta = document.createElement("div");
      meta.className = "item-meta";
      const title = document.createElement("h3");
      title.className = "item-title";
      title.textContent = `${order.customerName} (${order.customerPhone || "No phone"})`;
      const itemsLine = document.createElement("p");
      itemsLine.className = "item-detail";
      itemsLine.textContent = (order.items || []).map((item) => `${item.name} ×${item.qty}`).join(", ");
      meta.append(title, itemsLine);

      if (order.notes) {
        const noteLine = document.createElement("p");
        noteLine.className = "incoming-order-note";
        noteLine.textContent = `Note: ${order.notes}`;
        meta.append(noteLine);
      }

      if (order.paymentRef) {
        const refLine = document.createElement("p");
        refLine.className = "incoming-order-ref";
        refLine.textContent = `Customer transfer ref: ${order.paymentRef}`;
        meta.append(refLine);
      }

      const actions = document.createElement("div");
      actions.className = "sale-record-actions incoming-order-actions";
      const price = document.createElement("span");
      price.className = "item-price";
      price.textContent = formatMoney(order.total);

      const btnGroup = document.createElement("div");
      btnGroup.className = "sale-btn-group incoming-btn-group";

      if (order.status === "pending_approval") {
        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "incoming-accept-btn";
        acceptBtn.dataset.orderAction = "accept";
        acceptBtn.textContent = "Accept Order";

        const declineBtn = document.createElement("button");
        declineBtn.type = "button";
        declineBtn.className = "item-delete-btn incoming-decline-btn";
        declineBtn.dataset.orderAction = "reject";
        declineBtn.textContent = "Decline";

        btnGroup.append(acceptBtn, declineBtn);
      } else if (order.status === "awaiting_payment" || order.status === "payment_submitted") {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "item-action-btn";
        copyBtn.dataset.orderAction = "copy-pay-link";
        copyBtn.dataset.payUrl = payUrl;
        copyBtn.textContent = "Copy Pay Link";

        const waBtn = document.createElement("a");
        waBtn.className = "whatsapp-btn";
        waBtn.target = "_blank";
        waBtn.rel = "noopener";
        waBtn.href = buildPaymentLinkWhatsAppUrl(order, payUrl);
        waBtn.textContent = "Send Payment Link";

        const openLink = document.createElement("a");
        openLink.className = "item-action-btn";
        openLink.href = `pay.html?order=${encodeURIComponent(order.id)}`;
        openLink.textContent = "View Pay Page ↗";

        const paidBtn = document.createElement("button");
        paidBtn.type = "button";
        paidBtn.className = "incoming-accept-btn";
        paidBtn.dataset.orderAction = "mark-paid";
        paidBtn.textContent = "Mark Paid";

        btnGroup.append(copyBtn, waBtn, openLink, paidBtn);
      } else if (order.status === "paid") {
        const viewLink = document.createElement("a");
        viewLink.className = "item-action-btn";
        viewLink.href = `pay.html?order=${encodeURIComponent(order.id)}`;
        viewLink.textContent = "Payment Summary ↗";
        btnGroup.append(viewLink);
      }

      actions.append(price, btnGroup);
      card.append(top, meta, actions);
      incomingList.append(card);
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.incomingFilter || "all";
      filterBtns.forEach((pill) => pill.setAttribute("aria-pressed", String(pill === btn)));
      renderIncomingOrders();
    });
  });

  incomingList.addEventListener("click", async (event) => {
    const actionBtn = event.target.closest("[data-order-action]");
    if (!actionBtn) return;
    const card = actionBtn.closest("[data-order-id]");
    const orderId = card?.dataset.orderId;
    if (!orderId) return;

    const action = actionBtn.dataset.orderAction;
    if (action === "copy-pay-link") {
      const payUrl = actionBtn.dataset.payUrl || getPageAbsoluteUrl(`pay.html?order=${encodeURIComponent(orderId)}`);
      const copied = await copyTextWithFeedback(payUrl, actionBtn, "Copy Pay Link");
      if (copied) showInlineToast(toastEl, `Payment link for #${orderId} copied to clipboard.`);
      return;
    }

    const orders = loadCustomerOrders();
    const order = orders.find((entry) => entry.id === orderId);
    if (!order) return;

    if (action === "accept") {
      order.status = "awaiting_payment";
      saveCustomerOrders(orders);
      renderIncomingOrders();
      showInlineToast(toastEl, `Accepted #${orderId}! You can now send the payment details link to ${order.customerName}.`);
    } else if (action === "reject") {
      order.status = "rejected";
      saveCustomerOrders(orders);
      renderIncomingOrders();
      showInlineToast(toastEl, `Order #${orderId} was declined.`);
    } else if (action === "mark-paid") {
      order.status = "paid";
      saveCustomerOrders(orders);
      appendOrderToSalesList(order);
      renderIncomingOrders();
      showInlineToast(toastEl, `Order #${orderId} marked as Paid and added to Sales & Invoices.`);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === CUSTOMER_ORDERS_STORAGE_KEY) renderIncomingOrders();
  });

  renderIncomingOrders();
}

function initPaymentDetailsPage() {
  if (document.body.dataset.storefrontPage !== "pay") return;

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get("order") || "";
  const toastEl = document.getElementById("pay-page-toast");

  const setElText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  function getActiveOrder() {
    const orders = loadCustomerOrders();
    if (requestedId) {
      const found = orders.find((entry) => entry.id.toLowerCase() === requestedId.toLowerCase());
      if (found) return found;
    }
    return orders.find((entry) => entry.status === "awaiting_payment") || orders[0] || DEFAULT_CUSTOMER_ORDERS[1];
  }

  function renderPaymentPage() {
    const settings = loadVendorSettings();
    const order = getActiveOrder();
    const info = ORDER_STATUS_INFO[order.status] || ORDER_STATUS_INFO.awaiting_payment;

    const brandNameEl = document.querySelector(".storefront-brand-name");
    if (brandNameEl) brandNameEl.textContent = settings.storeName;
    document.querySelectorAll("[data-store-name]").forEach((el) => {
      el.textContent = settings.storeName;
    });
    setElText("pay-vendor-store-val", settings.storeName);
    setElText("pay-pending-store-name", settings.storeName);

    const receiptFooterEl = document.getElementById("pay-receipt-footer");
    if (receiptFooterEl) {
      receiptFooterEl.textContent = settings.receiptFooter || "";
      receiptFooterEl.hidden = !settings.receiptFooter;
    }

    const subtotal = Number(order.subtotal ?? order.total) || 0;
    const discount = Number(order.discount ?? 0) || 0;
    const taxRate = Number(settings.taxRate) || 0;
    const tax = order.tax > 0 ? Number(order.tax) : Math.round(subtotal * (taxRate / 100) * 100) / 100;
    const total = subtotal - discount + tax;

    setElText("pay-order-id-label", `Order #${order.id}`);
    setElText("pay-hero-total", formatMoney(total));
    setElText("pay-hero-sub", `${settings.storeName} · Ordered ${order.createdAt || "Today"}`);
    setElText("pay-ref-code", order.id);
    setElText("bank-ref-val", order.id);
    setElText("pay-pickup-ref", order.id);
    setElText("pay-card-amount", formatMoney(total));
    setElText("pay-order-date", order.createdAt || "Today");
    setElText("pay-items-count", `${(order.items || []).reduce((sum, item) => sum + item.qty, 0)} item(s) selected`);
    setElText("pay-subtotal", formatMoney(subtotal));
    setElText("pay-discount", formatMoney(discount));
    setElText("pay-tax", formatMoney(tax));
    setElText("pay-grand-total", formatMoney(total));

    // Render ALL saved bank transfer accounts (primary first)
    const bankAccountsContainer = document.getElementById("pay-bank-accounts-list");
    if (bankAccountsContainer) {
      const sortedBanks = [...(settings.bankAccounts || [])].sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
      if (!sortedBanks.length) {
        const emptyNote = document.createElement("p");
        emptyNote.className = "storefront-empty";
        emptyNote.textContent = "No bank account configured yet. Please contact the vendor on WhatsApp for payment details.";
        bankAccountsContainer.replaceChildren(emptyNote);
      } else {
        bankAccountsContainer.replaceChildren(
          ...sortedBanks.map((acct) => {
            const box = document.createElement("div");
            box.className = "pay-bank-box";

            const makeRow = (label, value, isMono = false, copyable = false, badgeText = "") => {
              const row = document.createElement("div");
              row.className = "pay-bank-row";
              const left = document.createElement("div");
              const lbl = document.createElement("span");
              lbl.className = "pay-bank-label";
              lbl.textContent = label;
              const val = document.createElement("strong");
              val.className = isMono ? "pay-bank-value pay-mono" : "pay-bank-value";
              val.textContent = value;
              left.append(lbl, val);
              row.append(left);
              if (badgeText) {
                const badge = document.createElement("span");
                badge.className = "item-type-badge";
                badge.dataset.tone = "service";
                badge.textContent = badgeText;
                row.append(badge);
              } else if (copyable && value) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "item-action-btn pay-copy-btn";
                btn.textContent = "Copy";
                btn.addEventListener("click", async () => {
                  const ok = await copyTextWithFeedback(value, btn, "Copy");
                  if (ok) showInlineToast(toastEl, `Copied ${value} to clipboard.`);
                });
                row.append(btn);
              }
              return row;
            };

            box.append(
              makeRow("Bank Name", acct.bankName, false, false, acct.isPrimary ? "Primary" : ""),
              makeRow("Account Name", acct.accountName),
              makeRow("Account Number", acct.accountNumber, true, true),
            );
            if (acct.routingCode) {
              box.append(makeRow("Routing / Sort Code / IBAN", acct.routingCode, true, true));
            }
            return box;
          }),
        );
      }
    }

    const instructionsEl = document.getElementById("pay-instructions-note");
    if (instructionsEl) {
      instructionsEl.textContent = settings.paymentInstructions || "";
      instructionsEl.hidden = !settings.paymentInstructions;
    }

    // Online payment link button (when set in Store Settings)
    const onlineBtn = document.getElementById("pay-online-link-btn");
    const cardDesc = document.getElementById("pay-card-desc");
    const cardHint = document.getElementById("pay-card-hint");
    if (onlineBtn) {
      const hasUrl = /^https?:\/\//i.test(settings.paymentLinkUrl || "");
      onlineBtn.hidden = !hasUrl;
      if (hasUrl) {
        onlineBtn.href = settings.paymentLinkUrl;
        if (cardDesc) cardDesc.textContent = `Pay securely via ${settings.storeName}'s online checkout link.`;
        if (cardHint) cardHint.textContent = `After paying online, come back and click "I've Completed Payment" below.`;
      }
    }

    // Apply enabled payment method tabs
    const methodFlags = {
      transfer: settings.payTransfer !== false,
      card: settings.payCard !== false,
      pickup: settings.payCash !== false,
    };
    let firstVisibleTab = null;
    document.querySelectorAll("[data-pay-tab]").forEach((tab) => {
      const enabled = methodFlags[tab.dataset.payTab] ?? true;
      tab.hidden = !enabled;
      if (enabled && !firstVisibleTab) firstVisibleTab = tab;
    });
    if (firstVisibleTab) {
      const selected = document.querySelector('[data-pay-tab][aria-selected="true"]:not([hidden])') || firstVisibleTab;
      document.querySelectorAll("[data-pay-tab]").forEach((t) => t.setAttribute("aria-selected", String(t === selected)));
      document.querySelectorAll("[data-pay-panel]").forEach((p) => {
        p.hidden = p.dataset.payPanel !== selected.dataset.payTab;
      });
    }

    const pickupHint = document.querySelector('[data-pay-panel="pickup"] .pay-alt-hint');
    if (pickupHint) {
      pickupHint.textContent = `${getTodayHoursText(settings)}${settings.address ? ` · ${settings.address}` : ""} · Ref: ${order.id}`;
    }

    const copyRefBtn = document.getElementById("copy-ref-btn");
    if (copyRefBtn) copyRefBtn.dataset.copyValue = order.id;

    setElText("pay-customer-name", order.customerName || "—");
    setElText("pay-customer-phone", order.customerPhone || "—");
    setElText("pay-customer-email", order.customerEmail || "Not provided");

    const notesWrap = document.getElementById("pay-notes-wrap");
    if (notesWrap) {
      notesWrap.hidden = !order.notes;
      setElText("pay-customer-notes", order.notes || "");
    }

    const badge = document.getElementById("pay-status-badge");
    if (badge) {
      badge.dataset.tone = info.tone;
      badge.textContent =
        order.status === "awaiting_payment"
          ? "Accepted • Ready for Payment"
          : order.status === "payment_submitted"
            ? "Payment Reported • Verifying"
            : order.status === "paid"
              ? "Paid • Confirmed"
              : info.label;
    }

    const amountLabel = document.getElementById("pay-amount-label");
    const grandLabel = document.getElementById("pay-grand-label");
    const statusNote = document.getElementById("pay-status-note");
    const pendingLock = document.getElementById("pay-pending-lock");
    const methodsContent = document.getElementById("pay-methods-content");
    const confirmForm = document.getElementById("pay-confirm-form");
    const markSentBtn = document.getElementById("mark-payment-sent-btn");

    if (order.status === "pending_approval") {
      if (amountLabel) amountLabel.textContent = "Estimated Total";
      if (grandLabel) grandLabel.textContent = "Estimated Total";
      if (statusNote) statusNote.textContent = "Your order request has been received and is awaiting vendor approval. Once accepted, bank transfer and payment options will appear below.";
      if (pendingLock) pendingLock.hidden = false;
      if (methodsContent) methodsContent.hidden = true;
    } else if (order.status === "rejected") {
      if (amountLabel) amountLabel.textContent = "Order Total";
      if (grandLabel) grandLabel.textContent = "Order Total";
      if (statusNote) statusNote.textContent = "This order was declined by the vendor. Please contact Northstar Studio LLC on WhatsApp if you have questions.";
      if (pendingLock) pendingLock.hidden = true;
      if (methodsContent) methodsContent.hidden = true;
    } else if (order.status === "paid") {
      if (amountLabel) amountLabel.textContent = "Total Paid";
      if (grandLabel) grandLabel.textContent = "Total Paid";
      if (statusNote) statusNote.textContent = "Payment confirmed! Thank you for your business with Northstar Studio LLC.";
      if (pendingLock) pendingLock.hidden = true;
      if (methodsContent) methodsContent.hidden = false;
      if (confirmForm) confirmForm.hidden = true;
    } else if (order.status === "payment_submitted") {
      if (amountLabel) amountLabel.textContent = "Payment Reported";
      if (grandLabel) grandLabel.textContent = "Total Amount";
      if (statusNote) statusNote.textContent = "We've notified Northstar Studio LLC that your payment has been sent. They will verify and mark your order as paid shortly.";
      if (pendingLock) pendingLock.hidden = true;
      if (methodsContent) methodsContent.hidden = false;
      if (confirmForm) confirmForm.hidden = false;
      if (markSentBtn) {
        markSentBtn.disabled = true;
        markSentBtn.textContent = "Payment Reported ✓";
      }
    } else {
      if (amountLabel) amountLabel.textContent = "Total Amount Due";
      if (grandLabel) grandLabel.textContent = "Total Due";
      if (statusNote) statusNote.textContent = "Your order has been accepted by the vendor. Review the selected items below and complete payment using any of the options provided.";
      if (pendingLock) pendingLock.hidden = true;
      if (methodsContent) methodsContent.hidden = false;
      if (confirmForm) confirmForm.hidden = false;
      if (markSentBtn) {
        markSentBtn.disabled = false;
        markSentBtn.textContent = "I've Completed Payment";
      }
    }

    const itemsList = document.getElementById("pay-items-list");
    if (itemsList) {
      itemsList.replaceChildren(
        ...(order.items || []).map((item) => {
          const row = document.createElement("div");
          row.className = "pay-item-row";

          const left = document.createElement("div");
          left.className = "pay-item-info";
          const name = document.createElement("strong");
          name.className = "pay-item-name";
          name.textContent = item.name;
          const meta = document.createElement("span");
          meta.className = "pay-item-meta";
          const typeLabel = item.type === "service" ? "Service" : item.type === "subscription" ? "Subscription" : "Product";
          meta.textContent = `${typeLabel} · ${item.sku} · ${formatMoney(item.unitPrice)}${item.unit || ""} × ${item.qty}`;
          left.append(name, meta);

          const price = document.createElement("span");
          price.className = "pay-item-price";
          price.textContent = formatMoney(item.lineTotal);

          row.append(left, price);
          return row;
        }),
      );
    }

    const waBtn = document.getElementById("pay-whatsapp-vendor-link");
    if (waBtn) {
      const waDigits = String(settings.whatsapp || VENDOR_WHATSAPP_PHONE).replace(/\D/g, "") || VENDOR_WHATSAPP_PHONE;
      const msg = `Hi ${settings.storeName}, regarding my order #${order.id} (${formatMoney(total)}).`;
      waBtn.href = `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`;
    }
  }

  // Tabs
  const tabs = Array.from(document.querySelectorAll("[data-pay-tab]"));
  const panels = Array.from(document.querySelectorAll("[data-pay-panel]"));
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.payTab;
      tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      panels.forEach((p) => {
        p.hidden = p.dataset.payPanel !== target;
      });
    });
  });

  // Copy buttons
  document.querySelectorAll("[data-copy-value]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copyValue || "";
      const copied = await copyTextWithFeedback(value, btn, "Copy");
      if (copied) showInlineToast(toastEl, `Copied ${value} to clipboard.`);
    });
  });

  // Print buttons
  [document.getElementById("pay-print-btn"), document.getElementById("pay-print-inline-btn")].forEach((btn) => {
    btn?.addEventListener("click", () => window.print());
  });

  // Customer marks payment sent
  document.getElementById("pay-confirm-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const order = getActiveOrder();
    const refInput = document.getElementById("pay-tx-reference");
    const orders = loadCustomerOrders();
    const match = orders.find((entry) => entry.id === order.id);
    if (match) {
      match.status = "payment_submitted";
      match.paymentRef = refInput?.value.trim() || "Customer confirmed transfer";
      saveCustomerOrders(orders);
      renderPaymentPage();
      showInlineToast(toastEl, `Thank you! Northstar Studio LLC has been notified that payment for #${order.id} was sent.`);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === CUSTOMER_ORDERS_STORAGE_KEY || event.key === VENDOR_SETTINGS_STORAGE_KEY) renderPaymentPage();
  });

  renderPaymentPage();
}

const BUSINESS_PROFILE_STORAGE_KEY = "pb-business-profile";

const STARTER_CATEGORIES_BY_INDUSTRY = {
  general: [
    { id: "general-items", name: "Featured Items" },
    { id: "best-sellers", name: "Best Sellers" },
    { id: "bundles", name: "Bundles & Packages" },
  ],
  fashion: [
    { id: "tops-dresses", name: "Tops & Dresses" },
    { id: "footwear", name: "Footwear" },
    { id: "bags-accessories", name: "Bags & Accessories" },
    { id: "tailoring", name: "Alterations & Tailoring" },
  ],
  food: [
    { id: "meals", name: "Main Meals" },
    { id: "drinks", name: "Drinks & Smoothies" },
    { id: "snacks", name: "Pastries & Snacks" },
    { id: "catering", name: "Event Catering" },
  ],
  beauty: [
    { id: "hair-care", name: "Hair Care" },
    { id: "skincare", name: "Skincare Products" },
    { id: "styling-services", name: "Braiding & Styling" },
    { id: "makeup-nails", name: "Makeup & Nails" },
  ],
  electronics: [
    { id: "phones-tablets", name: "Phones & Tablets" },
    { id: "accessories", name: "Chargers & Accessories" },
    { id: "repairs", name: "Diagnostics & Repairs" },
    { id: "screen-battery", name: "Screen & Battery Swap" },
  ],
  provisions: [
    { id: "groceries", name: "Daily Groceries" },
    { id: "beverages", name: "Beverages" },
    { id: "household", name: "Household Essentials" },
    { id: "bulk-packs", name: "Wholesale Packs" },
  ],
  professional: [
    { id: "consulting", name: "Consulting" },
    { id: "design-dev", name: "Design & Build" },
    { id: "retainers", name: "Monthly Retainers" },
    { id: "audits", name: "Audits & Strategy" },
  ],
  logistics: [
    { id: "same-day", name: "Same-Day Dispatch" },
    { id: "interstate", name: "Interstate Delivery" },
    { id: "errands", name: "Errands & Pickups" },
    { id: "packaging", name: "Packaging Supplies" },
  ],
  health: [
    { id: "otc-meds", name: "Everyday Essentials" },
    { id: "supplements", name: "Vitamins & Supplements" },
    { id: "consultations", name: "Consultations" },
    { id: "personal-care", name: "Personal Care" },
  ],
  home: [
    { id: "furniture", name: "Furniture" },
    { id: "hardware", name: "Tools & Hardware" },
    { id: "decor", name: "Home Decor" },
    { id: "installation", name: "Installations" },
  ],
};

function loadBusinessProfile() {
  try {
    const raw = localStorage.getItem(BUSINESS_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function saveBusinessProfile(profile) {
  try {
    localStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage access errors
  }
}

function applyBusinessProfileToVendorShell() {
  const profile = loadBusinessProfile();
  if (!profile) return;

  const mode = profile.businessMode || "both";
  const trackStock = profile.trackStock !== false;
  const appointments = Boolean(profile.appointments);
  const catalogLabel = mode === "products" ? "Products" : mode === "services" ? "Services" : "Catalog";
  const ordersLabel = mode === "products" ? "Orders" : mode === "services" ? "Jobs & Bookings" : "Orders & Jobs";
  const modeDisplay = mode === "products" ? "Products Only" : mode === "services" ? "Services Only" : "Products & Services";

  document.body.dataset.businessMode = mode;

  // Sidebar & mobile nav labels
  document.querySelectorAll('a[href="inventory.html"].sidebar-link span, a[href="inventory.html"].bottom-nav-link span').forEach((el) => {
    el.textContent = catalogLabel;
  });
  document.querySelectorAll('a[href="sales.html"].sidebar-link span, a[href="sales.html"].bottom-nav-link span').forEach((el) => {
    el.textContent = ordersLabel;
  });

  // Settings summary
  const summaryMode = document.getElementById("settings-summary-mode");
  if (summaryMode) summaryMode.textContent = modeDisplay;

  // Inventory / Catalog page adaptation
  const inventoryGrid = document.getElementById("catalog-grid");
  const addItemForm = document.getElementById("add-item-form");
  if (inventoryGrid && addItemForm) {
    const pageTitle = document.querySelector(".vendor-page-title");
    const sectionHeading = document.getElementById("inventory-heading");
    const dialogTitle = document.getElementById("add-item-title");
    const typeFieldset = addItemForm.querySelector("fieldset.payment-fieldset");
    const stockField = document.getElementById("stock-qty-field");
    const costField = document.getElementById("cost-price-field");
    const skuInput = document.getElementById("item-sku");
    const skuField = skuInput?.closest(".form-field");
    const nameInput = document.getElementById("item-name");
    const priceLabel = document.querySelector('label[for="item-sell-price"]');

    const setFilterPillVisible = (cat, visible) => {
      const pill = document.querySelector(`.filter-pill[data-category="${cat}"]`);
      if (pill) pill.hidden = !visible;
    };

    if (mode === "products") {
      if (pageTitle) pageTitle.textContent = "Products & Stock";
      if (sectionHeading) sectionHeading.textContent = "Products";
      if (dialogTitle) dialogTitle.textContent = "Add Product";
      if (typeFieldset) typeFieldset.hidden = true;
      const prodRadio = addItemForm.querySelector('input[name="item_type"][value="product"]');
      if (prodRadio) prodRadio.checked = true;
      if (stockField) stockField.hidden = !trackStock;
      if (costField) costField.hidden = false;
      if (skuField) skuField.hidden = false;
      if (skuInput) skuInput.required = true;
      setFilterPillVisible("service", false);
      setFilterPillVisible("subscription", false);
      if (!trackStock) {
        setFilterPillVisible("low-stock", false);
        setFilterPillVisible("out-of-stock", false);
      }
    } else if (mode === "services") {
      if (pageTitle) pageTitle.textContent = "Services Catalog";
      if (sectionHeading) sectionHeading.textContent = "Services";
      if (dialogTitle) dialogTitle.textContent = "Add Service";
      if (typeFieldset) typeFieldset.hidden = true;
      const svcRadio = addItemForm.querySelector('input[name="item_type"][value="service"]');
      if (svcRadio) svcRadio.checked = true;
      if (stockField) stockField.hidden = true;
      if (costField) costField.hidden = true;
      if (skuField) skuField.hidden = true;
      if (skuInput) skuInput.required = false;
      if (nameInput) nameInput.placeholder = "e.g. Hair Braiding, Phone Repair";
      if (priceLabel) priceLabel.innerHTML = 'Service Price <span aria-hidden="true">*</span>';
      setFilterPillVisible("product", false);
      setFilterPillVisible("low-stock", false);
      setFilterPillVisible("out-of-stock", false);
    } else {
      if (pageTitle) pageTitle.textContent = "Products & Services";
      if (sectionHeading) sectionHeading.textContent = "Products & Services";
      if (dialogTitle) dialogTitle.textContent = "Add Product or Service";
      if (typeFieldset) typeFieldset.hidden = false;
      if (!trackStock) {
        if (stockField) stockField.hidden = true;
        setFilterPillVisible("low-stock", false);
        setFilterPillVisible("out-of-stock", false);
      }
    }
  }

  // Customer Order Storefront (order.html) adaptation
  if (document.body.dataset.storefrontPage === "order") {
    const heroTitle = document.querySelector(".storefront-title");
    const heroSub = document.querySelector(".storefront-subtitle");
    const catalogHeading = document.getElementById("storefront-catalog-heading");
    const summaryTitle = document.querySelector(".storefront-summary-title");
    const checkoutTitle = document.getElementById("order-checkout-title");
    const submitBtn = document.getElementById("submit-customer-order-btn");
    const notesLabel = document.querySelector('label[for="order-customer-notes"]');
    const notesInput = document.getElementById("order-customer-notes");

    const setStoreFilterVisible = (val, visible) => {
      const btn = document.querySelector(`[data-store-filter="${val}"]`);
      if (btn) btn.hidden = !visible;
    };

    const storeName = loadVendorSettings().storeName;

    if (mode === "products") {
      if (heroTitle) heroTitle.textContent = "Browse & Place Your Order";
      if (catalogHeading) catalogHeading.textContent = "Available Products";
      setStoreFilterVisible("service", false);
      setStoreFilterVisible("subscription", false);
    } else if (mode === "services") {
      if (heroTitle) heroTitle.textContent = "Request a Service";
      if (heroSub) {
        const strong = document.createElement("strong");
        strong.dataset.storeName = "";
        strong.textContent = storeName;
        heroSub.replaceChildren(
          "Choose the services you need from ",
          strong,
          " and send your request. We’ll confirm availability and share your payment details link.",
        );
      }
      if (catalogHeading) catalogHeading.textContent = "Available Services";
      if (summaryTitle) summaryTitle.textContent = "Your Request";
      if (checkoutTitle) checkoutTitle.textContent = "Review & Send Request";
      if (submitBtn) submitBtn.textContent = "Send Service Request →";
      if (notesLabel) {
        notesLabel.innerHTML = appointments
          ? 'Preferred Date, Time &amp; Job Notes <span class="storefront-optional">(optional)</span>'
          : 'Job Details &amp; Notes <span class="storefront-optional">(optional)</span>';
      }
      if (notesInput) {
        notesInput.placeholder = appointments
          ? "Preferred date/time, location, and any details..."
          : "Describe what you need and any special instructions...";
      }
      setStoreFilterVisible("product", false);
    } else {
      if (heroTitle) heroTitle.textContent = "Browse Products & Services";
      if (catalogHeading) catalogHeading.textContent = "Available Products & Services";
      if (appointments && notesInput) {
        notesInput.placeholder = "Preferred date/time, delivery address, or special requests...";
      }
    }
  }
}

function initOnboardingPage() {
  const page = document.querySelector("[data-onboarding-page]");
  if (!page) return;

  const form = document.getElementById("onboarding-form");
  if (!form) return;

  const steps = Array.from(form.querySelectorAll("[data-onboard-step]"));
  const backBtn = document.getElementById("onboard-back-btn");
  const nextBtn = document.getElementById("onboard-next-btn");
  const finishBtn = document.getElementById("onboard-finish-btn");
  const stepLabel = document.getElementById("onboard-step-label");
  const progressBar = document.getElementById("onboard-progressbar");
  const progressFill = document.getElementById("onboard-progress-fill");
  const mascot = document.querySelector("[data-auth-mascot]");
  const mascotMsg = document.querySelector("[data-mascot-message]");
  const asideNote = document.getElementById("onboard-aside-note");
  const toast = document.getElementById("auth-status-toast");

  const productsSection = document.getElementById("onboard-products-section");
  const servicesSection = document.getElementById("onboard-services-section");
  const step2Sub = document.getElementById("onboard-step2-sub");
  const transferToggle = document.getElementById("pay-method-transfer");
  const bankBox = document.getElementById("onboard-bank-box");

  const existing = loadBusinessProfile();
  if (existing) {
    const modeRadio = form.querySelector(`input[name="business_mode"][value="${existing.businessMode}"]`);
    if (modeRadio) modeRadio.checked = true;
    const industryEl = document.getElementById("onboard-industry");
    if (industryEl && existing.industry) industryEl.value = existing.industry;
    if (typeof existing.trackStock === "boolean") {
      const el = document.getElementById("opt-track-stock");
      if (el) el.checked = existing.trackStock;
    }
    if (typeof existing.wholesale === "boolean") {
      const el = document.getElementById("opt-wholesale");
      if (el) el.checked = existing.wholesale;
    }
    if (typeof existing.appointments === "boolean") {
      const el = document.getElementById("opt-appointments");
      if (el) el.checked = existing.appointments;
    }
    if (typeof existing.deposits === "boolean") {
      const el = document.getElementById("opt-deposits");
      if (el) el.checked = existing.deposits;
    }
    if (Array.isArray(existing.fulfillment)) {
      form.querySelectorAll('input[name="fulfillment"]').forEach((el) => {
        el.checked = existing.fulfillment.includes(el.value);
      });
    }
    if (Array.isArray(existing.pricingModel)) {
      form.querySelectorAll('input[name="pricing_model"]').forEach((el) => {
        el.checked = existing.pricingModel.includes(el.value);
      });
    }
    if (Array.isArray(existing.paymentMethods)) {
      form.querySelectorAll('input[name="payment_methods"]').forEach((el) => {
        el.checked = existing.paymentMethods.includes(el.value);
      });
    }
    if (existing.primaryGoal) {
      const goalRadio = form.querySelector(`input[name="primary_goal"][value="${existing.primaryGoal}"]`);
      if (goalRadio) goalRadio.checked = true;
    }
  }

  let currentStep = 1;

  const getSelectedMode = () => {
    const checked = form.querySelector('input[name="business_mode"]:checked');
    return checked ? checked.value : "products";
  };

  const syncConditionalPanels = () => {
    const mode = getSelectedMode();
    const showProducts = mode === "products" || mode === "both";
    const showServices = mode === "services" || mode === "both";
    if (productsSection) productsSection.hidden = !showProducts;
    if (servicesSection) servicesSection.hidden = !showServices;

    const sectionsWrap = document.getElementById("onboard-sections-wrap");
    if (sectionsWrap) sectionsWrap.classList.toggle("is-split", showProducts && showServices);

    // Update live workspace preview in left aside
    const previewMode = document.getElementById("onboard-preview-mode");
    const previewCatalog = document.getElementById("onboard-preview-catalog");
    const previewOrders = document.getElementById("onboard-preview-orders");
    const previewOrderTitle = document.getElementById("onboard-preview-order-title");
    if (previewMode) {
      previewMode.textContent = mode === "products" ? "Products Only" : mode === "services" ? "Services Only" : "Products & Services";
    }
    if (previewCatalog) {
      previewCatalog.textContent = mode === "products" ? "Products" : mode === "services" ? "Services" : "Catalog";
    }
    if (previewOrders) {
      previewOrders.textContent = mode === "products" ? "Orders" : mode === "services" ? "Jobs & Bookings" : "Orders & Jobs";
    }
    if (previewOrderTitle) {
      previewOrderTitle.textContent =
        mode === "products"
          ? "Browse & Place Your Order"
          : mode === "services"
            ? "Request a Service"
            : "Browse Products & Services";
    }

    if (step2Sub) {
      step2Sub.textContent =
        mode === "products"
          ? "Quick toggles for your stock and order delivery."
          : mode === "services"
            ? "Quick toggles for how you price and schedule work."
            : "Quick toggles for both your products and your services.";
    }
    if (bankBox && transferToggle) {
      bankBox.hidden = !transferToggle.checked;
    }
  };

  const stepCopy = {
    1: {
      msg: "Tell us what you sell.",
      note: "We’ll shape your menus, categories, and order link to match your business.",
    },
    2: {
      msg: "Nice! A quick tune-up.",
      note: "These defaults keep your day-to-day screens clean and focused on what matters.",
    },
    3: {
      msg: "Almost ready to launch!",
      note: "Add how customers pay you so receipts and payment links work right away.",
    },
  };

  const renderStep = (step) => {
    currentStep = Math.max(1, Math.min(3, step));
    syncConditionalPanels();

    steps.forEach((panel) => {
      panel.hidden = Number(panel.dataset.onboardStep) !== currentStep;
    });

    document.querySelectorAll("[data-stepper-item]").forEach((item) => {
      const idx = Number(item.dataset.stepperItem);
      const dot = item.querySelector(".onboard-stepper-dot");
      if (idx === currentStep) {
        item.setAttribute("aria-current", "step");
        item.classList.remove("is-done");
        if (dot) dot.textContent = String(idx);
      } else if (idx < currentStep) {
        item.removeAttribute("aria-current");
        item.classList.add("is-done");
        if (dot) dot.textContent = "✓";
      } else {
        item.removeAttribute("aria-current");
        item.classList.remove("is-done");
        if (dot) dot.textContent = String(idx);
      }
    });

    if (stepLabel) stepLabel.textContent = `Step ${currentStep} of 3`;
    if (progressBar) progressBar.setAttribute("aria-valuenow", String(currentStep));
    if (progressFill) progressFill.style.width = `${(currentStep / 3) * 100}%`;

    if (backBtn) backBtn.hidden = currentStep === 1;
    if (nextBtn) nextBtn.hidden = currentStep === 3;
    if (finishBtn) finishBtn.hidden = currentStep !== 3;

    if (mascotMsg && stepCopy[currentStep]) mascotMsg.textContent = stepCopy[currentStep].msg;
    if (asideNote && stepCopy[currentStep]) asideNote.textContent = stepCopy[currentStep].note;
    if (mascot) mascot.dataset.mood = currentStep === 3 ? "watching" : "idle";
  };

  form.querySelectorAll('input[name="business_mode"]').forEach((radio) => {
    radio.addEventListener("change", syncConditionalPanels);
  });
  transferToggle?.addEventListener("change", syncConditionalPanels);

  nextBtn?.addEventListener("click", () => renderStep(currentStep + 1));
  backBtn?.addEventListener("click", () => renderStep(currentStep - 1));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const businessMode = getSelectedMode();
    const industry = document.getElementById("onboard-industry")?.value || "general";
    const fulfillment = Array.from(form.querySelectorAll('input[name="fulfillment"]:checked')).map((el) => el.value);
    const pricingModel = Array.from(form.querySelectorAll('input[name="pricing_model"]:checked')).map((el) => el.value);
    const paymentMethods = Array.from(form.querySelectorAll('input[name="payment_methods"]:checked')).map((el) => el.value);
    const primaryGoal = form.querySelector('input[name="primary_goal"]:checked')?.value || "profit";

    const profile = {
      businessMode,
      industry,
      trackStock: Boolean(document.getElementById("opt-track-stock")?.checked),
      wholesale: Boolean(document.getElementById("opt-wholesale")?.checked),
      fulfillment,
      pricingModel,
      appointments: Boolean(document.getElementById("opt-appointments")?.checked),
      deposits: Boolean(document.getElementById("opt-deposits")?.checked),
      paymentMethods,
      primaryGoal,
      completedAt: new Date().toISOString(),
    };
    saveBusinessProfile(profile);

    // Seed starter categories for the selected industry
    const starter = STARTER_CATEGORIES_BY_INDUSTRY[industry];
    if (starter && starter.length) {
      saveVendorCategories(starter.map((item) => ({ ...item })));
    }

    // Sync relevant flags into vendor settings
    const settings = loadVendorSettings();
    settings.enableServices = businessMode === "services" || businessMode === "both";
    settings.enableDelivery = fulfillment.includes("delivery");
    settings.enablePickup = fulfillment.includes("pickup");
    settings.payCash = paymentMethods.includes("cash");
    settings.payTransfer = paymentMethods.includes("transfer");
    settings.payCard = paymentMethods.includes("pos");

    const bankName = document.getElementById("onboard-bank-name")?.value.trim();
    const accountNumber = document.getElementById("onboard-account-number")?.value.trim();
    const accountName = document.getElementById("onboard-account-name")?.value.trim();
    if (bankName && accountNumber) {
      settings.bankAccounts = [
        {
          id: "bank-onboard-1",
          bankName,
          accountName: accountName || settings.storeName,
          accountNumber,
          routingCode: "",
          isPrimary: true,
        },
        ...settings.bankAccounts.filter((b) => b.id !== "bank-onboard-1").map((b) => ({ ...b, isPrimary: false })),
      ];
    }
    saveVendorSettings(settings);

    if (mascot) mascot.dataset.mood = "success";
    if (mascotMsg) mascotMsg.textContent = "All set! Welcome in.";
    if (toast) {
      toast.textContent = "Workspace tailored! Opening your dashboard…";
      toast.hidden = false;
    }

    window.setTimeout(() => {
      window.location.href = "../home.html";
    }, 650);
  });

  renderStep(1);
}

initTheme();
initMobileNavDrawer();
initAuthPages();
initOnboardingPage();
initLandingMenu();
initLandingMascot();
initLandingVideoModal();
initBalancePrivacyToggle();
initCatalogFilter();
initVendorCategories();
initRecordSale();
initInventoryPage();
initSalesPage();
initReportsPage();
initAdminPage();
initAdminFinancePage();
initExpensesPage();
initCustomersPage();
initSuperAdminPage();
initAdminPlansPage();
initAdminSupportPage();
initAdminReportsPage();
initOrderStorefrontPage();
initVendorOrderLinkAndIncoming();
initPaymentDetailsPage();
initVendorSettingsPage();
syncVendorShellFromSettings();
applyBusinessProfileToVendorShell();
