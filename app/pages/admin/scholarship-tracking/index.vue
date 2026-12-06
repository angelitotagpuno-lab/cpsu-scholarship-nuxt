<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch } from "vue";

import { useAuthStore } from "~/stores/auth.store";

import { useScholarshipTrackingStore } from "~/stores/scholarship-tracking.store";

import type {
	ScholarGrant,
	ScholarshipTracking,
	TrackingQuery,
	TrackingSort,
	TrackingSemester,
	TrackingType,
} from "~/types/scholarship-tracking";

import TrackingSummary from "./components/tracking-summary.vue";
import TrackingTable from "./components/tracking-table.vue";

import BatchModal from "./components/batch-modal.vue";
import ViewModal from "./components/view-modal.vue";
import ArchiveModal from "./components/archive-modal.vue";

definePageMeta({
	layout: "admin",
});

// TYPES
interface ProgramOption {
	id: string;
	name: string;
}

interface OfferingOption {
	id: string;
	scholarshipProgramId: string | null;
	schoolYear: string;
	isActive: boolean;
	isArchived: boolean;
}

interface PaginatedResponse<T> {
	data: T[];
	meta?: {
		hasNext?: boolean;
		totalPages?: number;
	};
}

// STORES
const authStore = useAuthStore();
const store = useScholarshipTrackingStore();

// COMPOSABLES
const toast = useToast();
const overlay = useOverlay();
const config = useRuntimeConfig();

// MODALS
const batchModal = overlay.create(BatchModal);
const viewModal = overlay.create(ViewModal);
const archiveModal = overlay.create(ArchiveModal);

// STATE
const programs = ref<ProgramOption[]>([]);
const offerings = ref<OfferingOption[]>([]);

const isLoadingOfferings = ref(false);
const offeringError = ref("");
const isOpeningModal = ref(false);

const search = ref("");
const showFilters = ref(false);

// COMPUTED
const grant = computed(() => store.query.scholarGrant || "TES");

const isAdmin = computed(() => authStore.user?.role?.toLowerCase() === "admin");

// FILTER OPTIONS
const grantOptions: {
	label: string;
	value: ScholarGrant;
}[] = [
	{ label: "TES", value: "TES" },
	{ label: "TDP", value: "TDP" },
];

const archiveOptions = [
	{ label: "Active Records", value: "active" },
	{ label: "Archived Records", value: "archived" },
];

const semesterOptions = [
	{ label: "All Semesters", value: "all" },
	{ label: "1st Semester", value: "1" },
	{ label: "2nd Semester", value: "2" },
];

const typeOptions = [
	{ label: "All Types", value: "all" },
	{ label: "New", value: "New" },
	{ label: "Continuing", value: "Continuing" },
	{ label: "Not Specified", value: "null" },
];

const statusOptions = [
	{ label: "All Statuses", value: "all" },
	{ label: "Completed", value: "true" },
	{ label: "Pending", value: "false" },
];

const prStatusOptions = [
	{ label: "All Statuses", value: "all" },
	{ label: "Arrived", value: "true" },
	{ label: "Pending", value: "false" },
];

const statusFilters = [
	{
		label: "Billing",
		key: "billingStatus",
	},
	{
		label: "Payroll",
		key: "payrollStatus",
	},
	{
		label: "Stipend Release",
		key: "stipendReleaseStatus",
	},
	{
		label: "Liquidation",
		key: "liquidationStatus",
	},
	{
		label: "PR Arrived",
		key: "prArrived",
	},
] as const;

const sortOptions: {
	label: string;
	value: TrackingSort;
}[] = [
	{ label: "Date Created", value: "createdAt" },
	{ label: "Last Updated", value: "updatedAt" },
	{ label: "Batch Number", value: "batchNumber" },
	{ label: "Semester", value: "semester" },
	{ label: "Academic Year", value: "academicYear" },
	{ label: "Date Billed", value: "dateBilled" },
	{ label: "Date Payrolled", value: "datePayrolled" },
	{ label: "Date Released", value: "dateReleased" },
	{ label: "Date Liquidated", value: "dateLiquidated" },
	{ label: "Administrative Cost", value: "administrativeCost" },
];

const orderOptions = [
	{ label: "Descending", value: "desc" },
	{ label: "Ascending", value: "asc" },
];

const perPageOptions = [
	{ label: "10", value: 10 },
	{ label: "20", value: 20 },
	{ label: "50", value: 50 },
	{ label: "100", value: 100 },
];

// API BASE URL
function getApiBaseUrl() {
	const base = String(config.public.baseUrl || "").replace(/\/+$/, "");

	return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
}

// FETCH ALL PROGRAMS AND OFFERINGS
async function fetchAllPages<T extends { id: string }>(endpoint: string) {
	const result: T[] = [];
	const seen = new Set<string>();

	let page = 1;

	while (true) {
		const response = await $fetch<PaginatedResponse<T> | T[]>(`${getApiBaseUrl()}${endpoint}`, {
			method: "GET",
			credentials: "include",
			query: {
				page,
				perPage: 20,
			},
		});

		const rows = Array.isArray(response) ? response : response.data;

		if (!Array.isArray(rows)) {
			throw new Error(`Unexpected response from ${endpoint}`);
		}

		let added = 0;

		for (const row of rows) {
			if (!seen.has(row.id)) {
				seen.add(row.id);
				result.push(row);
				added++;
			}
		}

		if (Array.isArray(response)) break;

		const hasNext =
			response.meta?.hasNext ??
			(response.meta?.totalPages !== undefined ? page < response.meta.totalPages : false);

		if (!hasNext) break;

		if (added === 0) {
			throw new Error(`Pagination did not advance for ${endpoint}`);
		}

		page++;
	}

	return result;
}

async function loadOfferings() {
	if (isLoadingOfferings.value) return;

	isLoadingOfferings.value = true;
	offeringError.value = "";

	try {
		const [programList, offeringList] = await Promise.all([
			fetchAllPages<ProgramOption>("/scholarship-programs"),
			fetchAllPages<OfferingOption>("/program-offerings"),
		]);

		programs.value = programList;
		offerings.value = offeringList;
	} catch (error) {
		console.error("Failed to load offerings:", error);

		offeringError.value = "Unable to load scholarship offerings. Please retry.";
	} finally {
		isLoadingOfferings.value = false;
	}
}

// MATCH OFFERINGS WITH TES OR TDP
const matchingOfferings = computed(() => {
	const programIds = new Set(
		programs.value
			.filter((program) => program.name.trim().toUpperCase() === grant.value)
			.map((program) => program.id),
	);

	return offerings.value.filter(
		(offering) =>
			offering.scholarshipProgramId !== null && programIds.has(offering.scholarshipProgramId),
	);
});

// OFFERING SELECT OPTIONS
const offeringOptions = computed(() =>
	matchingOfferings.value.map((offering) => ({
		label: `${grant.value} — ${offering.schoolYear} (${
			offering.isArchived ? "Archived" : offering.isActive ? "Open" : "Closed"
		}) — ${offering.id.slice(0, 8)}`,

		value: offering.id,
	})),
);

const offeringFilterOptions = computed(() => [
	{ label: "All Offerings", value: "all" },
	...offeringOptions.value,
]);

// ACADEMIC YEAR OPTIONS
const academicYearOptions = computed(() => [
	{ label: "All Academic Years", value: "all" },

	...Array.from(new Set(matchingOfferings.value.map((offering) => offering.schoolYear)))
		.sort((a, b) => b.localeCompare(a))
		.map((year) => ({
			label: year,
			value: year,
		})),
]);

// SEARCH DEBOUNCE
let searchTimer: ReturnType<typeof setTimeout> | undefined;

function cancelSearch() {
	if (searchTimer) {
		clearTimeout(searchTimer);
		searchTimer = undefined;
	}
}

watch(search, (value) => {
	cancelSearch();

	if ((store.query.search || "") === value.trim()) {
		return;
	}

	searchTimer = setTimeout(() => {
		void store.searchTracking(value);
	}, 350);
});

onBeforeUnmount(cancelSearch);

// FILTER HANDLERS
async function changeGrant(value: ScholarGrant) {
	if (grant.value === value) return;

	cancelSearch();
	search.value = "";

	await store.setGrant(value);
}

async function changeArchive(value: string) {
	await store.setFilters({
		isArchived: value === "archived",
	});
}

function changeStatus(key: (typeof statusFilters)[number]["key"], value: string) {
	const filters: Partial<TrackingQuery> = {};

	filters[key] = value === "all" ? undefined : value === "true";

	void store.setFilters(filters);
}

async function resetFilters() {
	cancelSearch();
	search.value = "";

	await store.resetFilters();
}

// REFRESH
async function refreshPage() {
	await Promise.all([store.fetchTracking(), loadOfferings()]);
}

// ADD BATCH
async function openAddModal() {
	if (isLoadingOfferings.value) return;

	if (offeringError.value) {
		await loadOfferings();
	}

	if (offeringError.value) {
		toast.add({
			title: "Unable to load offerings",
			color: "error",
		});

		return;
	}

	if (offeringOptions.value.length === 0) {
		toast.add({
			title: `No ${grant.value} offerings found`,
			description: "Create a scholarship offering before adding a tracking batch.",
			color: "warning",
		});

		return;
	}

	batchModal.open({
		grant: grant.value,
		offerings: offeringOptions.value,
	});
}

// VIEW BATCH
async function openViewModal(record: ScholarshipTracking) {
	if (isOpeningModal.value) return;

	isOpeningModal.value = true;

	try {
		const latest = await store.getTracking(record.id);

		viewModal.open({
			record: latest,
		});
	} catch (error) {
		console.error("Failed to load batch:", error);

		toast.add({
			title: "Failed to load batch details",
			color: "error",
		});
	} finally {
		isOpeningModal.value = false;
	}
}

// EDIT BATCH
async function openEditModal(record: ScholarshipTracking) {
	if (record.isArchived || isOpeningModal.value) {
		return;
	}

	isOpeningModal.value = true;

	try {
		const latest = await store.getTracking(record.id);

		if (latest.isArchived) {
			await store.fetchTracking();

			toast.add({
				title: "This batch has already been archived",
				color: "warning",
			});

			return;
		}

		batchModal.open({
			record: latest,
			grant: grant.value,
			offerings: offeringOptions.value,
		});
	} catch (error) {
		console.error("Failed to load batch:", error);

		toast.add({
			title: "Failed to load batch",
			color: "error",
		});
	} finally {
		isOpeningModal.value = false;
	}
}

// ARCHIVE BATCH
function openArchiveModal(record: ScholarshipTracking) {
	if (!isAdmin.value || record.isArchived) {
		return;
	}

	archiveModal.open({
		record,
	});
}

// INITIAL LOAD
onMounted(async () => {
	search.value = store.query.search || "";

	await Promise.all([store.fetchTracking(), loadOfferings()]);
});
</script>

<template>
	<div
		class="h-full w-full min-w-0 space-y-6 overflow-y-auto bg-slate-50 p-4 dark:bg-slate-950 md:p-6"
	>
		<!-- PAGE HEADER -->
		<div
			class="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
		>
			<div class="flex flex-wrap items-center justify-between gap-4">
				<div class="flex items-center gap-3">
					<UDashboardSidebarCollapse class="hidden lg:inline-flex" />

					<div>
						<h1 class="text-xl font-bold">Scholarship Tracking</h1>

						<p class="text-sm text-muted">
							Manage TES and TDP billing, payroll, stipend release, and liquidation records
						</p>
					</div>
				</div>

				<UButton
					label="Add Batch"
					icon="i-lucide-plus"
					:loading="isLoadingOfferings"
					:disabled="Boolean(store.query.isArchived)"
					@click="openAddModal"
				/>
			</div>
		</div>

		<!-- TES / TDP TABS -->
		<div class="flex gap-2">
			<UButton
				v-for="item in grantOptions"
				:key="item.value"
				:label="item.label"
				:variant="grant === item.value ? 'solid' : 'outline'"
				:color="grant === item.value ? 'primary' : 'neutral'"
				class="min-w-24 justify-center"
				@click="changeGrant(item.value)"
			/>
		</div>

		<!-- TRACKING API ERROR -->
		<UAlert
			v-if="store.errorMessage"
			color="error"
			variant="subtle"
			icon="i-lucide-alert-circle"
			:title="store.errorMessage"
		>
			<template #actions>
				<UButton
					label="Retry"
					color="error"
					variant="outline"
					size="sm"
					@click="store.fetchTracking()"
				/>
			</template>
		</UAlert>

		<!-- OFFERING API ERROR -->
		<UAlert
			v-if="offeringError"
			color="warning"
			variant="subtle"
			:title="offeringError"
		>
			<template #actions>
				<UButton
					label="Retry"
					color="warning"
					variant="outline"
					size="sm"
					@click="loadOfferings"
				/>
			</template>
		</UAlert>

		<!-- SUMMARY CARDS -->
		<TrackingSummary
			v-if="!store.errorMessage"
			:summary="store.summary"
			:loading="store.isLoading"
		/>

		<!-- TRACKING RECORDS -->
		<UCard class="min-w-0">
			<template #header>
				<div class="space-y-4">
					<!-- TABLE HEADER -->
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h2 class="font-semibold">{{ grant }} Tracking Records</h2>

							<p class="text-sm text-muted">
								{{ store.meta.total }}
								matching batches
							</p>
						</div>

						<UButton
							icon="i-lucide-refresh-cw"
							color="neutral"
							variant="outline"
							:loading="store.isLoading || isLoadingOfferings"
							aria-label="Refresh tracking"
							@click="refreshPage"
						/>
					</div>

					<!-- ACTIVE / ARCHIVED -->
					<div class="flex flex-wrap gap-2">
						<UButton
							v-for="item in archiveOptions"
							:key="item.value"
							:label="item.label"
							:color="
								Boolean(store.query.isArchived) === (item.value === 'archived')
									? 'primary'
									: 'neutral'
							"
							:variant="
								Boolean(store.query.isArchived) === (item.value === 'archived')
									? 'solid'
									: 'outline'
							"
							@click="changeArchive(item.value)"
						/>
					</div>

					<!-- SEARCH AND FILTERS -->
					<div class="flex flex-wrap items-center gap-3">
						<UInput
							v-model="search"
							icon="i-lucide-search"
							placeholder="Search batches..."
							:maxlength="200"
							class="min-w-48 flex-1"
						/>

						<UButton
							label="Filters"
							icon="i-lucide-list-filter"
							color="neutral"
							:variant="showFilters ? 'soft' : 'outline'"
							@click="showFilters = !showFilters"
						/>

						<UButton
							label="Reset"
							icon="i-lucide-rotate-ccw"
							color="neutral"
							variant="ghost"
							@click="resetFilters"
						/>
					</div>

					<!-- ADVANCED FILTERS -->
					<div
						v-if="showFilters"
						class="grid grid-cols-1 gap-4 rounded-lg border border-default p-4 sm:grid-cols-2 xl:grid-cols-4"
					>
						<!-- ACADEMIC YEAR -->
						<UFormField label="Academic Year">
							<USelect
								:model-value="store.query.academicYear || 'all'"
								:items="academicYearOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											academicYear: value === 'all' ? undefined : String(value),
										})
								"
							/>
						</UFormField>

						<!-- OFFERING -->
						<UFormField label="Offering">
							<USelect
								:model-value="store.query.offeringId || 'all'"
								:items="offeringFilterOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											offeringId: value === 'all' ? undefined : String(value),
										})
								"
							/>
						</UFormField>

						<!-- SEMESTER -->
						<UFormField label="Semester">
							<USelect
								:model-value="store.query.semester ? String(store.query.semester) : 'all'"
								:items="semesterOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											semester: value === 'all' ? undefined : (Number(value) as TrackingSemester),
										})
								"
							/>
						</UFormField>

						<!-- TYPE -->
						<UFormField label="Type">
							<USelect
								:model-value="store.query.type || 'all'"
								:items="typeOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											type: value === 'all' ? undefined : (value as TrackingType | 'null'),
										})
								"
							/>
						</UFormField>

						<!-- OPERATIONAL STATUS FILTERS -->
						<UFormField
							v-for="item in statusFilters"
							:key="item.key"
							:label="item.label"
						>
							<USelect
								:model-value="
									store.query[item.key] === undefined ? 'all' : String(store.query[item.key])
								"
								:items="item.key === 'prArrived' ? prStatusOptions : statusOptions"
								class="w-full"
								@update:model-value="(value) => changeStatus(item.key, String(value))"
							/>
						</UFormField>

						<!-- SORT -->
						<UFormField label="Sort By">
							<USelect
								:model-value="store.query.sort || 'createdAt'"
								:items="sortOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											sort: value as TrackingSort,
										})
								"
							/>
						</UFormField>

						<!-- ORDER -->
						<UFormField label="Order">
							<USelect
								:model-value="store.query.order || 'desc'"
								:items="orderOptions"
								class="w-full"
								@update:model-value="
									(value) =>
										store.setFilters({
											order: value as 'asc' | 'desc',
										})
								"
							/>
						</UFormField>
					</div>
				</div>
			</template>

			<!-- ARCHIVED NOTICE -->
			<UAlert
				v-if="store.query.isArchived"
				color="warning"
				variant="subtle"
				icon="i-lucide-archive"
				title="Viewing archived tracking records"
				description="Archived records are read-only."
				class="mb-4"
			/>

			<!-- TRACKING TABLE -->
			<TrackingTable
				v-if="!store.errorMessage"
				:data="store.records"
				:loading="store.isLoading"
				:is-admin="isAdmin"
				@view="openViewModal"
				@edit="openEditModal"
				@archive="openArchiveModal"
			/>

			<div
				v-else
				class="flex flex-col items-center gap-3 py-12 text-muted"
			>
				<UIcon
					name="i-lucide-alert-circle"
					class="size-8"
				/>

				<p>Unable to load tracking records.</p>

				<UButton
					label="Try Again"
					color="neutral"
					variant="outline"
					@click="store.fetchTracking()"
				/>
			</div>

			<!-- PAGINATION -->
			<template #footer>
				<div class="flex flex-wrap items-center justify-between gap-4">
					<div class="flex items-center gap-2">
						<span class="text-sm text-muted"> Rows per page </span>

						<USelect
							:model-value="store.query.perPage || 20"
							:items="perPageOptions"
							class="w-20"
							@update:model-value="
								(value) =>
									store.setFilters({
										perPage: Number(value),
									})
							"
						/>
					</div>

					<UPagination
						v-if="store.meta.total > 0 && !store.errorMessage"
						:page="store.meta.page"
						:items-per-page="store.meta.perPage"
						:total="store.meta.total"
						:disabled="store.isLoading"
						@update:page="store.changePage"
					/>
				</div>
			</template>
		</UCard>
	</div>
</template>
