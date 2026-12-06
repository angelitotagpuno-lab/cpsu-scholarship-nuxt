<!-- eslint-disable vue/operator-linebreak -->
<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { TableColumn } from "@nuxt/ui";

import { useAdminApplicationStore } from "~/stores/application.store";
import { useScholarshipStore } from "~/stores/scholarship.store";

import { applicationFormService } from "~/services/application-form.service";

import type { Application } from "~/types/application";
import type { FormVersion } from "~/types/application-form";

import { parseApiError } from "~/utils/api-error";

definePageMeta({ layout: "admin" });

type ApplicantTab = "overall" | "tdp" | "tes";
type ActionType = "accept" | "reject" | "delete" | "bulk";

const store = useAdminApplicationStore();
const scholarshipStore = useScholarshipStore();
const toast = useToast();

/* =========================
	 STATE
========================= */

const activeTab = ref<ApplicantTab>("overall");
const allApplications = ref<Application[]>([]);
const page = ref(1);
const pageSize = 50;
const isLoadingAll = ref(false);
const loadError = ref<string | null>(null);

const selected = ref<Application | null>(null);

const selectedFormVersion = ref<FormVersion | null>(null);

const isLoadingFormVersion = ref(false);

const formVersionError = ref<string | null>(null);

const showModal = ref(false);

const search = ref("");

const selectedIds = ref<string[]>([]);

const confirmAction = ref<ActionType | null>(null);

let detailRequest = 0;

/* =========================
	 TABLE COLUMNS
========================= */

const columns: TableColumn<Application>[] = [
	{ id: "rowNumber", header: "No." },
	{ accessorKey: "firstName", header: "Name" },
	{ id: "program", header: "Scholarship Program" },
	{ accessorKey: "course", header: "Course" },
	{ accessorKey: "yearLevel", header: "Year Level" },
	{ accessorKey: "status", header: "Status" },
	{ id: "actions", header: "Actions" },
];

/* =========================
	 PAGINATION
========================= */

const totalRecords = computed(() => matchingApplications.value.length);
const totalPages = computed(() => Math.ceil(totalRecords.value / pageSize));
const currentPage = computed(() => page.value);

/* =========================
	 SCHOLARSHIP PROGRAM
========================= */

function getProgramName(app: Application): string {
	const embeddedName = app.offering?.scholarshipProgram?.name;

	if (embeddedName) return embeddedName;

	const programId = app.offering?.scholarshipProgramId;

	if (!programId) return "Unknown";

	const program = scholarshipStore.items.find((item) => item.id === programId);

	return program?.name ?? "Unknown";
}

function getProgramType(app: Application): "tdp" | "tes" | "unknown" {
	const name = getProgramName(app).toLowerCase().trim();

	if (name === "tdp" || name.includes("tulong dunong")) {
		return "tdp";
	}

	if (name === "tes" || name.includes("tertiary education subsidy")) {
		return "tes";
	}

	return "unknown";
}

/* =========================
	 APPLICATION FILTERS
========================= */

const tdpApplications = computed(() =>
	allApplications.value.filter((app) => getProgramType(app) === "tdp"),
);

const tesApplications = computed(() =>
	allApplications.value.filter((app) => getProgramType(app) === "tes"),
);

const unknownApplications = computed(() =>
	allApplications.value.filter((app) => getProgramType(app) === "unknown"),
);

const matchingApplications = computed(() => {
	switch (activeTab.value) {
		case "tdp":
			return tdpApplications.value;

		case "tes":
			return tesApplications.value;

		default:
			return allApplications.value;
	}
});

const filteredApplications = computed(() => {
	const start = (page.value - 1) * pageSize;
	return matchingApplications.value.slice(start, start + pageSize);
});

/* =========================
	 APPROVAL ELIGIBILITY
========================= */

function canApprove(app: Application): boolean {
	return app.status === "pending" || app.status === "under_review";
}

const approvableApplications = computed(() => filteredApplications.value.filter(canApprove));

const allPendingSelected = computed(
	() =>
		approvableApplications.value.length > 0 &&
		approvableApplications.value.every((app) => selectedIds.value.includes(app.id)),
);

/* =========================
	 TAB INFORMATION
========================= */

const tabTitle = computed(() => {
	switch (activeTab.value) {
		case "tdp":
			return "TDP Applicants";

		case "tes":
			return "TES Applicants";

		default:
			return "All Scholarship Applicants";
	}
});

const tabs = computed(() => [
	{
		value: "overall" as const,
		label: "Overall Applicants",
		count: allApplications.value.length,
	},
	{
		value: "tdp" as const,
		label: "TDP Applicants",
		count: tdpApplications.value.length,
	},
	{
		value: "tes" as const,
		label: "TES Applicants",
		count: tesApplications.value.length,
	},
]);

/* =========================
	 INITIAL DATA
========================= */

onMounted(async () => {
	store.query.search = "";
	const results = await Promise.all([
		loadAllApplications(),

		scholarshipStore.fetchAll({
			page: 1,
			perPage: 100,
		}),
	]);

	if (!results[1]) {
		toast.add({
			title: "Unable to load scholarship programs",
			description: scholarshipStore.error ?? "Some applicants may have an unknown program.",
			color: "warning",
		});
	}
});

/* =========================
	 DISPLAY HELPERS
========================= */

function fullName(app: Application): string {
	return [app.firstName, app.middleName, app.lastName, app.extName].filter(Boolean).join(" ");
}

function getStatusColor(status: string) {
	switch (status) {
		case "approved":
		case "accepted":
			return "success";

		case "rejected":
			return "error";

		case "under_review":
			return "warning";

		default:
			return "neutral";
	}
}

function getStatusLabel(status: string): string {
	switch (status) {
		case "pending":
			return "Pending";

		case "under_review":
			return "Under Review";

		case "approved":
		case "accepted":
			return "Approved";

		case "rejected":
			return "Rejected";

		case "cancelled":
			return "Cancelled";

		default:
			return status;
	}
}

function getProgramColor(app: Application) {
	switch (getProgramType(app)) {
		case "tdp":
			return "info";

		case "tes":
			return "success";

		default:
			return "neutral";
	}
}

/* =========================
	 CHANGE TAB
========================= */

function changeTab(tab: ApplicantTab) {
	activeTab.value = tab;
	page.value = 1;
	selectedIds.value = [];
}

/* =========================
	 VIEW APPLICATION
========================= */

async function openView(app: Application) {
	const token = ++detailRequest;

	selected.value = null;
	selectedFormVersion.value = null;
	formVersionError.value = null;
	isLoadingFormVersion.value = false;

	const result = await store.getApplication(app.id);

	if (token !== detailRequest) return;

	if (!result) {
		toast.add({
			title: "Unable to load application",
			description: store.errorMessage ?? undefined,
			color: "error",
		});

		return;
	}

	selected.value = result;
	showModal.value = true;

	// Legacy applications do not have a form version.
	if (!result.formVersionId) {
		return;
	}

	isLoadingFormVersion.value = true;

	try {
		const version = await applicationFormService.show(result.formVersionId);

		if (token !== detailRequest) return;

		selectedFormVersion.value = version;
	} catch (error) {
		if (token !== detailRequest) return;

		formVersionError.value = parseApiError(
			error,
			"Unable to load the submitted application form version.",
		).message;
	} finally {
		if (token === detailRequest) {
			isLoadingFormVersion.value = false;
		}
	}
}

/* =========================
	 DYNAMIC APPLICATION ANSWERS
========================= */

function formatAnswer(value: unknown): string {
	if (value === true) return "Yes";

	if (value === false) return "No";

	if (value === null || value === undefined || value === "") {
		return "Not provided";
	}

	return String(value);
}

function formatFieldKey(key: string): string {
	const knownLabels: Record<string, string> = {
		lrn: "Learner Reference Number",
		region: "Region",
		fourPsId: "4Ps ID",
		pwdId: "PWD ID",
		ipId: "IP ID",
		indigenousPeopleGroup: "Indigenous Peoples Group",
		soloParentDependent: "Solo Parent Dependent",
	};

	if (Object.hasOwn(knownLabels, key)) {
		return knownLabels[key] ?? key;
	}

	const label = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");

	return label.charAt(0).toUpperCase() + label.slice(1);
}

const dynamicAnswers = computed(() => {
	const answers = selected.value?.answers ?? {};

	const fields = selectedFormVersion.value?.definition.fields ?? [];

	const definedAnswers = fields.map((field) => ({
		key: field.key,
		label: field.label,
		value: formatAnswer(answers[field.key]),
		required: field.required,
	}));

	const knownKeys = new Set(fields.map((field) => field.key));

	const additionalAnswers = Object.entries(answers)
		.filter(([key]) => !knownKeys.has(key))
		.map(([key, value]) => ({
			key,
			label: formatFieldKey(key),
			value: formatAnswer(value),
			required: false,
		}));

	return [...definedAnswers, ...additionalAnswers];
});

/* =========================
	 APPLICATION ACTIONS
========================= */

function requestAction(action: "accept" | "reject" | "delete") {
	if (store.isSaving || isLoadingAll.value) return;

	confirmAction.value = action;
}

async function executeAction() {
	if (!confirmAction.value || store.isSaving || isLoadingAll.value) return;

	const action = confirmAction.value;

	if (action === "accept" && (!selected.value || !canApprove(selected.value))) {
		return;
	}

	if (action === "reject" && (!selected.value || !canApprove(selected.value))) {
		return;
	}

	let success = false;

	if (action === "bulk") {
		const allowedIds = new Set(approvableApplications.value.map((app) => app.id));

		const ids = selectedIds.value.filter((id) => allowedIds.has(id));

		if (!ids.length) {
			toast.add({
				title: "No eligible applications selected",
				color: "warning",
			});

			return;
		}

		success = await store.acceptMultiple(ids);
	} else if (selected.value) {
		const id = selected.value.id;

		if (action === "accept") {
			success = await store.acceptApplication(id);
		} else if (action === "reject") {
			success = await store.rejectApplication(id);
		} else if (action === "delete") {
			success = await store.deleteApplication(id);
		}
	}

	if (!success) {
		toast.add({
			title: "Operation failed",
			description: store.errorMessage ?? "Please try again.",
			color: "error",
		});

		return;
	}

	const messages: Record<ActionType, string> = {
		accept: "Application approved successfully.",
		reject: "Application rejected successfully.",
		delete: "Application deleted successfully.",
		bulk: "Selected applications approved successfully.",
	};

	toast.add({
		title: "Success",
		description: messages[action],
		color: "success",
	});

	selectedIds.value = [];
	confirmAction.value = null;
	showModal.value = false;
	selected.value = null;
	selectedFormVersion.value = null;
	formVersionError.value = null;

	detailRequest++;
	isLoadingFormVersion.value = false;
	await loadAllApplications();
}

/* =========================
	 SEARCH
========================= */

// Fetch every server page before applying the local program filter.
// Keep the existing store/service contract; do not invent API filters.
async function loadAllApplications() {
	if (isLoadingAll.value) return;
	isLoadingAll.value = true;
	loadError.value = null;
	selectedIds.value = [];
	const records = new Map<string, Application>();
	try {
		store.query.perPage = pageSize;
		let serverPage = 1;
		while (true) {
			store.query.page = serverPage;
			await store.fetchApplications();
			if (store.errorMessage) throw new Error(store.errorMessage);
			if (!store.meta || store.meta.page !== serverPage) {
				throw new Error("Unexpected application pagination response.");
			}
			for (const app of store.items) records.set(app.id, app);
			if (!store.meta.hasNext) break;
			if (!store.items.length || serverPage >= store.meta.totalPages) {
				throw new Error("Inconsistent application pagination response.");
			}
			serverPage++;
		}
		allApplications.value = [...records.values()];
		page.value = Math.min(page.value, Math.max(1, totalPages.value));
	} catch (error) {
		allApplications.value = [];
		page.value = 1;
		loadError.value = error instanceof Error ? error.message : "Unable to load applicants.";
	} finally {
		store.query.page = 1;
		isLoadingAll.value = false;
	}
}

async function handleSearch() {
	if (isLoadingAll.value || store.isSaving) return;
	page.value = 1;
	store.query.search = search.value.trim();
	await loadAllApplications();
}

function changePage(nextPage: number) {
	if (nextPage < 1 || nextPage > totalPages.value || isLoadingAll.value || store.isSaving) return;
	page.value = nextPage;
	selectedIds.value = [];
}

/* =========================
	 REFRESH
========================= */

async function refreshApplications() {
	selectedIds.value = [];

	await Promise.all([
		loadAllApplications(),

		scholarshipStore.fetchAll({
			page: 1,
			perPage: 100,
		}),
	]);
}

/* =========================
	 BULK SELECTION
========================= */

function toggleSelected(id: string, checked: boolean) {
	if (checked) {
		const application = approvableApplications.value.find((app) => app.id === id);

		if (!application) return;

		if (!selectedIds.value.includes(id)) {
			selectedIds.value.push(id);
		}
	} else {
		selectedIds.value = selectedIds.value.filter((value) => value !== id);
	}
}

function toggleAll(checked: boolean) {
	selectedIds.value = checked ? approvableApplications.value.map((app) => app.id) : [];
}
</script>

<template>
	<div class="h-full min-w-0 space-y-6 overflow-y-auto bg-slate-50 p-3 sm:p-6 dark:bg-slate-950">
		<!-- PAGE HEADER -->
		<div
			class="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
		>
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex items-center gap-3">
					<UDashboardSidebarCollapse class="hidden lg:inline-flex" />

					<div>
						<h1 class="text-xl font-bold text-slate-900 dark:text-white">Applicants</h1>

						<p class="text-sm text-slate-500 dark:text-slate-400">
							View and manage TDP and TES scholarship applications.
						</p>
					</div>
				</div>

				<UButton
					label="Recommendations"
					icon="i-lucide-file-check-2"
					color="primary"
					variant="outline"
					to="/admin/applicants/recommendations"
				/>
			</div>
		</div>

		<!-- PROGRAM FILTER TABS -->
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
			<UButton
				v-for="tab in tabs"
				:key="tab.value"
				:color="activeTab === tab.value ? 'primary' : 'neutral'"
				:variant="activeTab === tab.value ? 'solid' : 'outline'"
				size="lg"
				block
				class="justify-between"
				:disabled="store.isSaving || isLoadingAll"
				@click="changeTab(tab.value)"
			>
				<span>{{ tab.label }}</span>

				<UBadge
					:color="activeTab === tab.value ? 'neutral' : 'primary'"
					variant="soft"
				>
					{{ tab.count }}
				</UBadge>
			</UButton>
		</div>

		<!-- TABLE CARD -->
		<UCard class="bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
			<div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="font-semibold text-slate-900 dark:text-white">
						{{ tabTitle }}
					</h2>

					<p class="text-sm text-slate-500 dark:text-slate-400">
						Showing {{ totalRecords ? (currentPage - 1) * pageSize + 1 : 0 }}–{{
							Math.min(currentPage * pageSize, totalRecords)
						}}
						of {{ totalRecords }} applicants
					</p>
				</div>

				<UBadge
					color="primary"
					variant="soft"
				>
					{{ totalRecords }} total records
				</UBadge>
			</div>

			<!-- SEARCH AND ACTIONS -->
			<div class="mb-4 flex flex-wrap items-center gap-2">
				<UInput
					v-model="search"
					icon="i-lucide-search"
					placeholder="Search applicants..."
					class="w-full sm:max-w-sm"
					:disabled="store.isSaving || isLoadingAll"
					@keyup.enter="handleSearch"
				/>

				<UButton
					label="Search"
					color="primary"
					:loading="store.isLoading || isLoadingAll"
					:disabled="store.isSaving || isLoadingAll"
					@click="handleSearch"
				/>

				<UButton
					label="Refresh"
					icon="i-lucide-refresh-cw"
					color="neutral"
					variant="outline"
					:loading="store.isLoading || isLoadingAll || scholarshipStore.loading"
					:disabled="store.isSaving || isLoadingAll"
					@click="refreshApplications"
				/>

				<UButton
					v-if="selectedIds.length"
					:label="`Approve Selected (${selectedIds.length})`"
					icon="i-lucide-check-check"
					color="success"
					:disabled="store.isSaving || store.isLoading || isLoadingAll"
					@click="confirmAction = 'bulk'"
				/>
			</div>

			<!-- MANUAL REVIEW NOTICE -->
			<UAlert
				title="Manual Scholarship Approval"
				description="Applicants marked Pending or Under Review may be approved manually after verification of their submitted information."
				icon="i-lucide-info"
				color="info"
				variant="soft"
				class="mb-4"
			/>

			<!-- APPLICATION ERROR -->
			<UAlert
				v-if="loadError || store.errorMessage"
				title="Application error"
				:description="loadError || store.errorMessage || undefined"
				color="error"
				variant="soft"
				class="mb-4"
			/>

			<!-- PROGRAM ERROR -->
			<UAlert
				v-if="scholarshipStore.error"
				title="Scholarship program error"
				:description="scholarshipStore.error"
				color="warning"
				variant="soft"
				class="mb-4"
			/>

			<!-- UNKNOWN PROGRAMS -->
			<UAlert
				v-if="unknownApplications.length"
				title="Unidentified scholarship programs"
				:description="`${unknownApplications.length} application(s) in the loaded results could not be matched to TDP or TES. They remain visible under Overall Applicants.`"
				color="warning"
				variant="soft"
				class="mb-4"
			/>

			<!-- APPLICATION TABLE -->
			<div class="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
				<!-- SELECT ALL -->
				<div
					v-if="approvableApplications.length"
					class="flex items-center gap-2 border-b p-3 dark:border-slate-800"
				>
					<UCheckbox
						:model-value="allPendingSelected"
						:disabled="store.isSaving || store.isLoading || isLoadingAll"
						@update:model-value="toggleAll($event === true)"
					/>

					<span class="text-xs text-slate-500">
						Select all pending and under-review applications in this view
					</span>
				</div>

				<UTable
					:data="filteredApplications"
					:columns="columns"
					:loading="store.isLoading || isLoadingAll || scholarshipStore.loading"
					class="min-w-[850px]"
				>
					<!-- ROW NUMBER -->
					<template #rowNumber-cell="{ row }">
						<span class="font-medium tabular-nums text-slate-500 dark:text-slate-400">
							{{ (currentPage - 1) * pageSize + row.index + 1 }}
						</span>
					</template>

					<!-- APPLICANT NAME -->
					<template #firstName-cell="{ row }">
						<div class="flex items-center gap-3">
							<UCheckbox
								v-if="canApprove(row.original)"
								:model-value="selectedIds.includes(row.original.id)"
								:disabled="store.isSaving || store.isLoading || isLoadingAll"
								@update:model-value="toggleSelected(row.original.id, $event === true)"
							/>

							<span class="font-medium">
								{{ fullName(row.original) }}
							</span>
						</div>
					</template>

					<!-- PROGRAM -->
					<template #program-cell="{ row }">
						<UBadge
							:color="getProgramColor(row.original)"
							variant="soft"
						>
							{{ getProgramName(row.original) }}
						</UBadge>
					</template>

					<!-- COURSE -->
					<template #course-cell="{ row }">
						{{ row.original.course?.abbreviation || row.original.course?.name || "N/A" }}
					</template>

					<!-- YEAR LEVEL -->
					<template #yearLevel-cell="{ row }">
						{{ row.original.yearLevel || "N/A" }}
					</template>

					<!-- STATUS -->
					<template #status-cell="{ row }">
						<UBadge
							:color="getStatusColor(row.original.status)"
							variant="soft"
						>
							{{ getStatusLabel(row.original.status) }}
						</UBadge>
					</template>

					<!-- ACTIONS -->
					<template #actions-cell="{ row }">
						<UButton
							label="View"
							icon="i-lucide-eye"
							size="sm"
							color="primary"
							variant="soft"
							:disabled="store.isSaving || isLoadingAll"
							@click="openView(row.original)"
						/>
					</template>
				</UTable>

				<!-- EMPTY STATE -->
				<div
					v-if="
						// eslint-disable-next-line vue/operator-linebreak
						!(store.isLoading || isLoadingAll) &&
						// eslint-disable-next-line vue/operator-linebreak
						!scholarshipStore.loading &&
						!filteredApplications.length
					"
					class="p-8 text-center text-sm text-slate-500"
				>
					No applicants found in this view on the current page.
				</div>
			</div>

			<!-- PAGINATION -->
			<div
				v-if="totalPages > 1"
				class="mt-4 flex flex-wrap items-center justify-between gap-3"
			>
				<p class="text-sm text-slate-500">Page {{ currentPage }} of {{ totalPages }}</p>

				<div class="flex gap-2">
					<UButton
						label="Previous"
						icon="i-lucide-chevron-left"
						color="neutral"
						variant="outline"
						:disabled="currentPage <= 1 || store.isLoading || isLoadingAll || store.isSaving"
						@click="changePage(currentPage - 1)"
					/>

					<UButton
						label="Next"
						trailing-icon="i-lucide-chevron-right"
						color="neutral"
						variant="outline"
						:disabled="
							currentPage >= totalPages || store.isLoading || isLoadingAll || store.isSaving
						"
						@click="changePage(currentPage + 1)"
					/>
				</div>
			</div>
		</UCard>

		<!-- APPLICATION DETAILS MODAL -->
		<UModal
			v-model:open="showModal"
			title="Application Details"
			description="Review the submitted scholarship application."
			:dismissible="!store.isSaving"
			:ui="{
				content: 'sm:max-w-3xl',
			}"
		>
			<template #body>
				<div
					v-if="selected"
					class="max-h-[65vh] space-y-6 overflow-y-auto pr-1"
				>
					<!-- APPLICANT HEADER -->
					<div class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
						<div class="flex items-center gap-3">
							<div
								class="flex size-12 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
							>
								<UIcon
									name="i-lucide-user-round"
									class="size-6"
								/>
							</div>

							<div class="min-w-0">
								<h3 class="break-words text-lg font-bold">
									{{ fullName(selected) }}
								</h3>

								<p class="text-xs text-slate-500">Scholarship Applicant</p>
							</div>
						</div>

						<div class="mt-3 flex flex-wrap gap-2">
							<UBadge
								:color="getProgramColor(selected)"
								variant="soft"
							>
								{{ getProgramName(selected) }}
							</UBadge>

							<UBadge
								:color="getStatusColor(selected.status)"
								variant="soft"
							>
								{{ getStatusLabel(selected.status) }}
							</UBadge>

							<UBadge
								v-if="selectedFormVersion"
								color="primary"
								variant="outline"
							>
								Form Version
								{{ selectedFormVersion.version }}
							</UBadge>
						</div>
					</div>

					<!-- STUDENT INFORMATION -->
					<section class="space-y-3">
						<div class="flex items-center gap-2">
							<UIcon
								name="i-lucide-contact"
								class="size-5 text-primary"
							/>

							<h3 class="font-semibold">Student Information</h3>
						</div>

						<div
							class="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-4 text-sm sm:grid-cols-2 dark:border-slate-800"
						>
							<div>
								<p class="text-xs text-slate-500">Student ID</p>

								<p class="break-all font-medium">
									{{ selected.studentId }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Course</p>

								<p class="font-medium">
									{{ selected.course?.name || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Year Level</p>

								<p class="font-medium">
									{{ selected.yearLevel || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">School Year</p>

								<p class="font-medium">
									{{ selected.offering?.schoolYear || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Birthdate</p>

								<p class="font-medium">
									{{ selected.birthdate || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Gender</p>

								<p class="font-medium capitalize">
									{{ selected.gender || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Email Address</p>

								<p class="break-all font-medium">
									{{ selected.email || "N/A" }}
								</p>
							</div>

							<div>
								<p class="text-xs text-slate-500">Contact Number</p>

								<p class="font-medium">
									{{ selected.contactNumber || "N/A" }}
								</p>
							</div>
						</div>
					</section>

					<!-- SUBMITTED APPLICATION FORM -->
					<section class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="flex items-center gap-2">
								<UIcon
									name="i-lucide-file-text"
									class="size-5 text-primary"
								/>

								<h3 class="font-semibold">Submitted Application Form</h3>
							</div>

							<UBadge
								v-if="selectedFormVersion"
								color="primary"
								variant="soft"
							>
								Version
								{{ selectedFormVersion.version }}
							</UBadge>

							<UBadge
								v-else-if="!selected.formVersionId"
								color="neutral"
								variant="soft"
							>
								Legacy Application
							</UBadge>
						</div>

						<!-- FORM VERSION LOADING -->
						<div
							v-if="isLoadingFormVersion"
							class="flex items-center gap-2 py-3 text-sm text-slate-500"
						>
							<UIcon
								name="i-lucide-loader-circle"
								class="size-5 animate-spin"
							/>

							Loading submitted form information...
						</div>

						<!-- FORM VERSION ERROR -->
						<UAlert
							v-if="formVersionError"
							color="warning"
							variant="soft"
							title="Form Version Unavailable"
							:description="formVersionError"
						/>

						<!-- FORM VERSION INFORMATION -->
						<div
							v-if="selectedFormVersion"
							class="space-y-2 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800"
						>
							<p>
								<b>Program:</b>
								{{ selectedFormVersion.programType.toUpperCase() }}
							</p>

							<p>
								<b>Form Version:</b>
								{{ selectedFormVersion.version }}
							</p>

							<p>
								<b>Memo Reference:</b>
								{{ selectedFormVersion.memoReference || "Not specified" }}
							</p>
						</div>

						<p
							v-if="selected.formVersionId"
							class="break-all text-xs text-slate-500"
						>
							Form Version ID:
							{{ selected.formVersionId }}
						</p>

						<!-- DYNAMIC ANSWERS -->
						<div
							v-if="dynamicAnswers.length"
							class="space-y-3"
						>
							<h4 class="text-sm font-semibold">Additional Application Information</h4>

							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<div
									v-for="answer in dynamicAnswers"
									:key="answer.key"
									class="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800"
								>
									<p class="text-xs font-medium text-slate-500 dark:text-slate-400">
										{{ answer.label }}

										<span
											v-if="answer.required"
											class="text-red-500"
										>
											*
										</span>
									</p>

									<p class="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
										{{ answer.value }}
									</p>
								</div>
							</div>
						</div>

						<p
							v-else-if="!isLoadingFormVersion"
							class="text-sm text-slate-500"
						>
							No additional application answers recorded.
						</p>
					</section>

					<!-- HISTORICAL INFORMATION -->
					<section
						v-if="
							selected.gwa || selected.birthplace || selected.citizenship || selected.schoolName
						"
						class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800"
					>
						<div class="flex items-center gap-2">
							<UIcon
								name="i-lucide-history"
								class="size-5 text-primary"
							/>

							<h3 class="font-semibold">Other Recorded Information</h3>
						</div>

						<div
							class="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2 dark:bg-slate-800"
						>
							<div
								v-if="selected.gwa !== null && selected.gwa !== undefined && selected.gwa !== ''"
							>
								<p class="text-xs text-slate-500">GWA (Historical)</p>

								<p class="font-medium">
									{{ selected.gwa }}
								</p>
							</div>

							<div v-if="selected.birthplace">
								<p class="text-xs text-slate-500">Birthplace</p>

								<p class="font-medium">
									{{ selected.birthplace }}
								</p>
							</div>

							<div v-if="selected.citizenship">
								<p class="text-xs text-slate-500">Citizenship</p>

								<p class="font-medium">
									{{ selected.citizenship }}
								</p>
							</div>

							<div v-if="selected.schoolName">
								<p class="text-xs text-slate-500">School</p>

								<p class="font-medium">
									{{ selected.schoolName }}
								</p>
							</div>
						</div>

						<p class="text-xs text-slate-500">
							Historical information is retained for reference and is not used by the new
							eligibility ranking.
						</p>
					</section>

					<!-- ADDRESSES -->
					<section class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
						<div class="flex items-center gap-2">
							<UIcon
								name="i-lucide-map-pin"
								class="size-5 text-primary"
							/>

							<h3 class="font-semibold">Addresses</h3>
						</div>

						<div
							v-for="(address, index) in selected.addresses ?? []"
							:key="address.id ?? index"
							class="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800"
						>
							<p class="mb-2 font-semibold capitalize">{{ address.type }} Address</p>

							<p class="break-words text-slate-600 dark:text-slate-300">
								{{
									[
										address.street,
										address.barangay,
										address.cityMunicipality,
										address.province,
										address.zipCode,
									]
										.filter(Boolean)
										.join(", ")
								}}
							</p>
						</div>

						<p
							v-if="!selected.addresses?.length"
							class="text-sm text-slate-500"
						>
							No address information recorded.
						</p>
					</section>

					<!-- PARENTS / GUARDIANS -->
					<section class="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
						<div class="flex items-center gap-2">
							<UIcon
								name="i-lucide-users"
								class="size-5 text-primary"
							/>

							<h3 class="font-semibold">Parents / Guardians</h3>
						</div>

						<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div
								v-for="(parent, index) in selected.parents ?? []"
								:key="parent.id ?? index"
								class="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800"
							>
								<UBadge
									color="neutral"
									variant="soft"
									class="capitalize"
								>
									{{ parent.type }}
								</UBadge>

								<p class="font-semibold">
									{{
										[parent.firstName, parent.middleName, parent.lastName, parent.extName]
											.filter(Boolean)
											.join(" ")
									}}
								</p>

								<p>
									<span class="text-slate-500"> Status: </span>

									{{ parent.vitalStatus || "N/A" }}
								</p>

								<p>
									<span class="text-slate-500"> Occupation: </span>

									{{ parent.occupation || "N/A" }}
								</p>

								<p>
									<span class="text-slate-500"> Monthly Income: </span>

									{{ parent.monthlyIncome || "N/A" }}
								</p>
							</div>
						</div>

						<p
							v-if="!selected.parents?.length"
							class="text-sm text-slate-500"
						>
							No parent or guardian information recorded.
						</p>
					</section>

					<!-- REVIEW NOTICE -->
					<UAlert
						v-if="canApprove(selected)"
						title="Verify Application Before Approval"
						description="Review the submitted information and applicable scholarship requirements before making a final decision."
						icon="i-lucide-clipboard-check"
						color="info"
						variant="soft"
					/>
				</div>
			</template>

			<!-- APPLICATION ACTIONS -->
			<template #footer>
				<div
					v-if="selected"
					class="flex w-full flex-wrap items-center justify-between gap-3"
				>
					<UButton
						label="Delete"
						icon="i-lucide-trash-2"
						color="error"
						variant="soft"
						:disabled="store.isSaving || isLoadingAll"
						@click="requestAction('delete')"
					/>

					<div class="flex flex-wrap justify-end gap-2">
						<UButton
							label="Close"
							color="neutral"
							variant="outline"
							:disabled="store.isSaving || isLoadingAll"
							@click="showModal = false"
						/>

						<template v-if="canApprove(selected)">
							<UButton
								label="Reject"
								icon="i-lucide-x"
								color="error"
								:disabled="store.isSaving || isLoadingAll"
								@click="requestAction('reject')"
							/>

							<UButton
								label="Approve"
								icon="i-lucide-check"
								color="success"
								:disabled="store.isSaving || isLoadingFormVersion"
								@click="requestAction('accept')"
							/>
						</template>
					</div>
				</div>
			</template>
		</UModal>

		<!-- CONFIRMATION MODAL -->
		<UModal
			:open="confirmAction !== null"
			title="Confirm Action"
			description="Please confirm the selected application operation."
			:dismissible="!store.isSaving"
			@update:open="
				if (!$event && !store.isSaving) {
					confirmAction = null;
				}
			"
		>
			<template #body>
				<div class="space-y-4">
					<!-- BULK APPROVAL -->
					<template v-if="confirmAction === 'bulk'">
						<UAlert
							title="Bulk Scholarship Approval"
							:description="`You are about to approve ${selectedIds.length} selected application(s).`"
							icon="i-lucide-check-check"
							color="warning"
							variant="soft"
						/>

						<p class="text-sm text-slate-600 dark:text-slate-300">
							Ensure all selected applicants have been reviewed and meet the applicable scholarship
							requirements.
						</p>

						<p class="text-xs text-slate-500">
							The backend will validate application status and available scholarship budget.
						</p>
					</template>

					<!-- INDIVIDUAL APPROVAL -->
					<template v-else-if="confirmAction === 'accept'">
						<UAlert
							title="Approve Scholarship Application"
							icon="i-lucide-check-circle"
							color="success"
							variant="soft"
							description="This action records your final approval of the scholarship application."
						/>

						<p
							v-if="selected"
							class="text-sm text-slate-600 dark:text-slate-300"
						>
							Are you sure you want to approve the application of
							<strong>{{ fullName(selected) }}</strong>?
						</p>
					</template>

					<!-- REJECTION -->
					<template v-else-if="confirmAction === 'reject'">
						<UAlert
							title="Reject Scholarship Application"
							icon="i-lucide-circle-x"
							color="warning"
							variant="soft"
							description="The applicant will be marked as rejected if the operation succeeds."
						/>

						<p
							v-if="selected"
							class="text-sm text-slate-600 dark:text-slate-300"
						>
							Are you sure you want to reject the application of
							<strong>{{ fullName(selected) }}</strong>?
						</p>
					</template>

					<!-- DELETE -->
					<template v-else-if="confirmAction === 'delete'">
						<UAlert
							title="Delete Application"
							icon="i-lucide-alert-triangle"
							color="error"
							variant="soft"
							description="This action cannot be undone."
						/>

						<p
							v-if="selected"
							class="text-sm text-slate-600 dark:text-slate-300"
						>
							Are you sure you want to delete the application of
							<strong>{{ fullName(selected) }}</strong>?
						</p>
					</template>

					<!-- OPERATION ERROR -->
					<UAlert
						v-if="store.errorMessage"
						title="Operation Error"
						:description="store.errorMessage"
						color="error"
						variant="soft"
					/>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="store.isSaving || isLoadingAll"
						@click="confirmAction = null"
					/>

					<UButton
						label="Confirm"
						:color="confirmAction === 'reject' || confirmAction === 'delete' ? 'error' : 'success'"
						:loading="store.isSaving"
						:disabled="store.isSaving || isLoadingAll"
						@click="executeAction"
					/>
				</div>
			</template>
		</UModal>
	</div>
</template>
