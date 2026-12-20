<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import LoginForm from './components/LoginForm.vue';
import ThemeToggleButton from './components/ThemeToggleButton.vue';
import { useThemeStore } from './stores/theme';
import { useAuthStore } from './stores/auth';
import { useOrdersStore } from './stores/orders';

const theme = useThemeStore();
const auth = useAuthStore();
const store = useOrdersStore();
const form = reactive({ productName: '', quantity: '', dueDate: '' });
const searchQuery = ref('');
const priorityFilter = ref('All');
const activeStatusTab = ref('All');
const statusTabs = [
  { value: 'All', label: 'All orders' },
  { value: 'In Progress', label: 'In progress' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Completed', label: 'Completed' },
];
const today = new Date().toISOString().slice(0, 10);
const prioritizedOrders = computed(() => [...store.orders].sort((a, b) => (
  (b.priorityScore ?? -1) - (a.priorityScore ?? -1)
  || a.dueDate.localeCompare(b.dueDate)
  || a.id - b.id
)));
const inProgressCount = computed(() => store.orders.filter((order) => order.status === 'In Progress').length);
const pendingCount = computed(() => store.orders.filter((order) => order.status === 'Pending').length);
const statusCounts = computed(() => ({
  All: store.orders.length,
  'In Progress': inProgressCount.value,
  Pending: pendingCount.value,
  Completed: store.orders.filter((order) => order.status === 'Completed').length,
}));
const hasActiveFilters = computed(() => (
  searchQuery.value.trim() !== ''
  || activeStatusTab.value !== 'All'
  || priorityFilter.value !== 'All'
));
const filteredOrders = computed(() => {
  const query = searchQuery.value.trim().toLowerCase().replace(/^#/, '');

  return prioritizedOrders.value.filter((order) => {
    const matchesSearch = !query
      || order.productName.toLowerCase().includes(query)
      || String(order.id).includes(query)
      || String(order.id).padStart(4, '0').includes(query);
    const matchesStatus = activeStatusTab.value === 'All' || order.status === activeStatusTab.value;
    const matchesPriority = priorityFilter.value === 'All' || order.priorityBand === priorityFilter.value;
    return matchesSearch && matchesStatus && matchesPriority;
  });
});

theme.applyTheme();
onMounted(() => auth.checkSession());
watch(() => auth.authenticated, (authenticated) => {
  if (authenticated) {
    store.loadOrders();
  } else {
    store.orders = [];
  }
});

async function submitOrder() {
  const saved = await store.createOrder({
    productName: form.productName,
    quantity: Number(form.quantity),
    dueDate: form.dueDate,
  });
  if (saved) {
    form.productName = '';
    form.quantity = '';
    form.dueDate = '';
  }
}

function nextStatus(order) {
  return order.status === 'Pending' ? 'In Progress' : 'Completed';
}

function clearFilters() {
  searchQuery.value = '';
  activeStatusTab.value = 'All';
  priorityFilter.value = 'All';
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`),
  );
}
</script>

<template>
  <div v-if="auth.checking" class="auth-loading" role="status">Checking your session…</div>
  <LoginForm v-else-if="!auth.authenticated" />
  <div v-else class="app-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="SuDu AI home">
        <span class="brand-mark" aria-hidden="true">S</span>
        <span>SuDu<span class="brand-light">AI</span></span>
      </a>
      <div class="topbar-actions">
        <div class="topbar-meta"><span class="live-dot"></span> Manufacturing workspace</div>
        <ThemeToggleButton />
        <button class="logout-button" type="button" @click="auth.logout">Sign out</button>
      </div>
    </header>

    <main class="page-content">
      <section class="page-heading" aria-labelledby="page-title">
        <div>
          <p class="eyebrow">OPERATIONS <span>/</span> PRODUCTION</p>
          <h1 id="page-title">Production orders</h1>
          <p class="page-subtitle">Plan, track, and keep every production run moving.</p>
        </div>
        <div class="today-label"><span aria-hidden="true">◷</span> Order overview</div>
      </section>

      <section class="stats-grid" aria-label="Order summary">
        <article class="stat-card">
          <div class="stat-top"><span class="stat-label">Total orders</span><span class="stat-icon total-icon" aria-hidden="true">▤</span></div>
          <strong>{{ store.orders.length }}</strong>
          <span class="stat-caption">production orders</span>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span class="stat-label">In progress</span><span class="stat-icon progress-icon" aria-hidden="true">◌</span></div>
          <strong>{{ inProgressCount }}</strong>
          <span class="stat-caption">actively being produced</span>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span class="stat-label">Pending</span><span class="stat-icon pending-icon" aria-hidden="true">◷</span></div>
          <strong>{{ pendingCount }}</strong>
          <span class="stat-caption">waiting to get started</span>
        </article>
      </section>

      <div class="content-grid">
        <section class="orders-panel panel" aria-labelledby="orders-title">
          <div class="panel-heading">
            <div>
              <h2 id="orders-title">All production orders</h2>
              <p>Ranked by due-date urgency (70%) and order size (30%)</p>
            </div>
            <span class="order-count">
              {{ hasActiveFilters ? `${filteredOrders.length} of ${store.orders.length} orders` : `${store.orders.length} orders` }}
            </span>
          </div>

          <div class="status-tabs" role="group" aria-label="Filter orders by status">
            <button
              v-for="tab in statusTabs"
              :key="tab.value"
              class="status-tab"
              :class="{ 'status-tab-active': activeStatusTab === tab.value }"
              type="button"
              :aria-pressed="activeStatusTab === tab.value"
              @click="activeStatusTab = tab.value"
            >
              {{ tab.label }} <span class="tab-count">{{ statusCounts[tab.value] }}</span>
            </button>
          </div>

          <div v-if="store.error" class="alert" role="alert">
            <span>{{ store.error }}</span>
            <button type="button" class="dismiss" aria-label="Dismiss error" @click="store.error = ''">×</button>
          </div>
          <div v-if="!store.loading && store.orders.length > 0" class="order-filters" role="search" aria-label="Search and filter production orders">
            <label class="search-field">
              <span class="visually-hidden">Search by product name or order ID</span>
              <span class="search-icon" aria-hidden="true">⌕</span>
              <input v-model="searchQuery" type="search" placeholder="Search product or order ID" />
            </label>
            <label class="filter-field">
              <span class="visually-hidden">Filter by priority</span>
              <select v-model="priorityFilter">
                <option value="All">All priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Normal">Normal</option>
                <option value="N/A">Not prioritized</option>
              </select>
            </label>
            <button v-if="hasActiveFilters" class="clear-filters" type="button" @click="clearFilters">Clear filters</button>
          </div>

          <Transition name="tab-fade" mode="out-in">
            <div :key="activeStatusTab" class="order-results">
              <div v-if="store.loading" class="empty-state" role="status">Loading production orders…</div>
              <div v-else-if="store.orders.length === 0" class="empty-state">
                <span class="empty-icon" aria-hidden="true">▤</span>
                <strong>No production orders yet</strong>
                <span>Create your first order using the form.</span>
              </div>
              <div v-else-if="filteredOrders.length === 0" class="empty-state filter-empty-state">
                <strong>No matching orders</strong>
                <span>Try changing your search or filters.</span>
                <button class="clear-filters" type="button" @click="clearFilters">Clear filters</button>
              </div>
              <div v-else class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Order ID</th>
                      <th scope="col">Product name</th>
                      <th scope="col">Quantity</th>
                      <th scope="col">Priority</th>
                      <th scope="col">Status</th>
                      <th scope="col">Due date</th>
                      <th scope="col"><span class="visually-hidden">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="order in filteredOrders" :key="order.id">
                      <td class="order-id">#{{ String(order.id).padStart(4, '0') }}</td>
                      <td class="product-cell">{{ order.productName }}</td>
                      <td>{{ order.quantity.toLocaleString() }} units</td>
                      <td class="priority-cell">
                        <span class="priority-badge" :class="`priority-${order.priorityBand.toLowerCase()}`">
                          {{ order.priorityScore === null ? 'N/A' : `${order.priorityScore} · ${order.priorityBand}` }}
                        </span>
                        <span class="priority-reason">{{ order.priorityReasons.join(' · ') }}</span>
                      </td>
                      <td><span class="status-badge" :class="`status-${order.status.toLowerCase().replace(' ', '-')}`">
                        <span class="status-dot"></span>{{ order.status }}
                      </span></td>
                      <td>{{ formatDate(order.dueDate) }}</td>
                      <td class="action-cell">
                        <button
                          v-if="order.status !== 'Completed'"
                          class="text-button"
                          type="button"
                          :aria-label="`${order.status === 'Pending' ? 'Start' : 'Complete'} order ${order.id}`"
                          @click="store.updateStatus(order, nextStatus(order))"
                        >{{ order.status === 'Pending' ? 'Start order' : 'Complete' }} <span aria-hidden="true">→</span></button>
                        <span v-else class="completed-label">Done</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </Transition>
          <p class="table-footnote">Scores update with the current date. Completed orders are excluded from prioritization.</p>
        </section>

        <aside class="create-panel panel" aria-labelledby="create-title">
          <div class="panel-heading create-heading">
            <div>
              <span class="form-icon" aria-hidden="true">＋</span>
              <h2 id="create-title">New production order</h2>
              <p>Add a job to your manufacturing schedule.</p>
            </div>
          </div>
          <form class="order-form" @submit.prevent="submitOrder">
            <label for="product-name">Product name <span class="required">*</span></label>
            <input id="product-name" v-model.trim="form.productName" name="productName" type="text" maxlength="120" placeholder="e.g. Precision valve, Model A" required />

            <label for="quantity">Quantity <span class="required">*</span></label>
            <div class="input-suffix">
              <input id="quantity" v-model="form.quantity" name="quantity" type="number" min="1" step="1" placeholder="Enter quantity" required />
              <span>units</span>
            </div>

            <label for="due-date">Due date <span class="required">*</span></label>
            <input id="due-date" v-model="form.dueDate" name="dueDate" type="date" :min="today" required />

            <button class="submit-button" type="submit" :disabled="store.saving">
              <span aria-hidden="true">＋</span>{{ store.saving ? 'Creating order…' : 'Create production order' }}
            </button>
            <p class="form-hint"><span class="required">*</span> Required fields</p>
          </form>
        </aside>
      </div>
      <footer class="page-footer"><span class="footer-mark">S</span> SuDu AI <span>·</span> Production planning made simple</footer>
    </main>
  </div>
</template>
