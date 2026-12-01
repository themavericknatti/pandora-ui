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

  if (!btn || !balanceEl || !submetricsEl) return;

  btn.addEventListener("click", () => {
    const isHidden = btn.getAttribute("aria-pressed") === "true";
    const nextHidden = !isHidden;

    btn.setAttribute("aria-pressed", String(nextHidden));
    btn.setAttribute("aria-label", nextHidden ? "Show business balance" : "Hide business balance");
    if (label) label.textContent = nextHidden ? "Show" : "Hide";

    balanceEl.textContent = nextHidden ? "••••••" : (balanceEl.dataset.raw || "$42,850.00");
    submetricsEl.textContent = nextHidden ? "AR •••• • AP ••••" : (submetricsEl.dataset.raw || "AR $8,420 • AP $3,150");
  });
}

function initCatalogFilter() {
  const filterBtns = document.querySelectorAll(".filter-pill[data-category]");
  const searchInput = document.getElementById("catalog-search");
  const searchForm = document.getElementById("home-search-form");
  const cards = document.querySelectorAll("#catalog-grid .item-card");

  let activeCategory = "all";
  let searchQuery = "";

  function updateCards() {
    const q = searchQuery.trim().toLowerCase();
    cards.forEach((card) => {
      const categories = (card.dataset.category || "").split(/\s+/);
      const matchesCat = activeCategory === "all" || categories.includes(activeCategory);
      const text = card.textContent?.toLowerCase() || "";
      const matchesQuery = !q || text.includes(q);
      card.hidden = !(matchesCat && matchesQuery);
    });
  }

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

function formatMoney(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(amount);
}

function initRecordSale() {
  const dialog = document.getElementById("record-sale-dialog");
  const form = document.getElementById("record-sale-form");
  const openBtns = document.querySelectorAll("[data-open-sale]");
  const closeBtn = document.getElementById("close-sale-dialog");
  const cancelBtn = document.getElementById("cancel-sale-dialog");

  const customerInput = document.getElementById("sale-customer");
  const itemSelect = document.getElementById("sale-item");
  const qtyInput = document.getElementById("sale-qty");
  const totalPreview = document.getElementById("sale-total-preview");
  const submitBtn = document.getElementById("submit-sale-btn");

  const balanceEl = document.getElementById("wallet-balance");
  const submetricsEl = document.getElementById("wallet-submetrics");
  const balanceToggleBtn = document.getElementById("toggle-balance-btn");
  const targetText = document.getElementById("revenue-target-text");
  const targetProgress = document.getElementById("revenue-target-progress");
  const activityList = document.getElementById("activity-list");
  const statusToast = document.getElementById("sale-status-toast");

  if (!dialog || !form || !itemSelect || !qtyInput) return;

  let cashBalance = 42850;
  let arBalance = 8420;
  const apBalance = 3150;
  let monthlyRevenue = 38400;
  const monthlyGoal = 50000;

  function computeTotal() {
    const selectedOption = itemSelect.options[itemSelect.selectedIndex];
    const unitPrice = Number(selectedOption?.dataset.price || 0);
    const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
    const total = unitPrice * qty;
    const formatted = formatMoney(total);
    if (totalPreview) totalPreview.textContent = formatted;
    if (submitBtn) submitBtn.textContent = `Record Sale • ${formatted}`;
    return { total, qty, itemName: selectedOption?.dataset.name || "Item" };
  }

  openBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.sku) {
        itemSelect.value = btn.dataset.sku;
      }
      computeTotal();
      dialog.showModal();
      customerInput?.focus();
    });
  });

  [closeBtn, cancelBtn].forEach((btn) => {
    btn?.addEventListener("click", () => dialog.close());
  });

  itemSelect.addEventListener("change", computeTotal);
  qtyInput.addEventListener("input", () => {
    qtyInput.setCustomValidity("");
    computeTotal();
  });

  qtyInput.addEventListener("invalid", () => {
    qtyInput.setCustomValidity("Please enter a quantity of 1 or more.");
  });

  form.addEventListener("submit", (event) => {
    // Prevent page reload on static demo; remove when wired to record-sale.php
    event.preventDefault();
    if (!form.reportValidity()) return;

    const { total, qty, itemName } = computeTotal();
    const customer = customerInput?.value.trim() || "Walk-in Customer";
    const method = form.querySelector('input[name="payment_method"]:checked')?.value || "Card";
    const isInvoiceAR = method === "Invoice";

    if (isInvoiceAR) {
      arBalance += total;
    } else {
      cashBalance += total;
    }
    monthlyRevenue += total;

    if (balanceEl && submetricsEl) {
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
      title.textContent = `${itemName} ×${qty} • ${customer}`;

      const date = document.createElement("p");
      date.className = "activity-date";
      date.textContent = `${isInvoiceAR ? "Invoiced (AR)" : `Paid (${method})`} • Just now`;

      info.append(title, date);
      left.append(icon, info);

      const amount = document.createElement("span");
      amount.className = "activity-amount";
      if (!isInvoiceAR) amount.dataset.type = "credit";
      amount.textContent = `+${formatMoney(total)}`;

      li.append(left, amount);
      activityList.prepend(li);
    }

    if (statusToast) {
      statusToast.textContent = `Recorded sale: ${itemName} (×${qty}) for ${customer} — ${formatMoney(total)} via ${method}.`;
      statusToast.hidden = false;
    }

    form.reset();
    computeTotal();
    dialog.close();
  });
}

initTheme();
initBalancePrivacyToggle();
initCatalogFilter();
initRecordSale();
