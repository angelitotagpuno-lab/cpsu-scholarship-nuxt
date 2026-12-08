<script setup lang="ts">
import { computed, ref, watch, h, resolveComponent } from "vue";

import type { TableColumn } from "@nuxt/ui";

import type { ScholarshipProgram } from "~/types/scholarship";
import type { ScholarshipOffering } from "~/types/scholarship-offering";
import type { EligibilitySuggestion } from "~/types/eligibility-suggestion";

import { useEligibilitySuggestionStore } from "~/stores/eligibility-suggestion.store";
import { useAdminApplicationStore } from "~/stores/application.store";

const props = defineProps<{
	offerings: ScholarshipOffering[];
	scholarshipPrograms: ScholarshipProgram[];
}>();

const store = useEligibilitySuggestionStore();

const applicationStore = useAdminApplicationStore();

const toast = useToast();

const UBadge = resolveComponent("UBadge");

/* =========================
   STATE
========================= */

const selectedProgram = ref<string>("TES");

const selectedOfferingId = ref("");

const search = ref("");

const priorityFilter = ref("all");

const page = ref(1);

const pageSize = ref(20);

const showConfirmModal = ref(false);

const confirmAction = ref<"generate" | "regenerate">("generate");

const isSubmitting = ref(false);

const applicantRefreshWarning = ref("");

/* =========================
   PROGRAM FILTER
========================= */

const programTabs = [
	{
		label: "TES",
		value: "TES",
	},
	{
		label: "TDP",
		value: "TDP",
	},
];

const filteredOfferings = computed(() => {
	const programIds = props.scholarshipPrograms
		.filter((program) => {
			const name = program.name.trim().toUpperCase();
			if (selectedProgram.value === "TES") {
				return name === "TES" || name.includes("TERTIARY EDUCATION SUBSIDY");
			}
			if (selectedProgram.value === "TDP") {
				return name === "TDP" || name.includes("TULONG DUNONG");
			}
			return false;
		})
		.map((program) => program.id);

	return props.offerings.filter(
		(offering) =>
			offering.scholarshipProgramId !== null && programIds.includes(offering.scholarshipProgramId),
	);
});

function getOfferingStatus(offering: ScholarshipOffering) {
	if (offering.isArchived) return "Archived";

	if (offering.isActive) return "Open";

	return "Closed";
}

const offeringOptions = computed(() =>
	filteredOfferings.value.map((offering) => ({
		label: `${offering.schoolYear} — ${getOfferingStatus(offering)}`,
		value: offering.id,
	})),
);

const selectedOffering = computed(() =>
	filteredOfferings.value.find((offering) => offering.id === selectedOfferingId.value),
);

const isBusy = computed(() => store.isBusy || isSubmitting.value);

/* =========================
   OFFERING STATUS
========================= */

const offeringStatus = computed(() => {
	if (!selectedOffering.value) {
		return "Not selected";
	}

	return getOfferingStatus(selectedOffering.value);
});

const offeringStatusColor = computed<"neutral" | "success" | "warning">(() => {
	if (selectedOffering.value?.isArchived) {
		return "neutral";
	}

	if (selectedOffering.value?.isActive) {
		return "success";
	}

	return "warning";
});

/* =========================
   ACTION PERMISSIONS
========================= */

const canGenerate = computed(
	() =>
		!!selectedOffering.value &&
		!selectedOffering.value.isActive &&
		store.offeringId === selectedOfferingId.value &&
		store.hasLoadedRuns &&
		!store.hasExistingRun &&
		!isBusy.value,
);

const canRegenerate = computed(
	() =>
		!!selectedOffering.value &&
		!selectedOffering.value.isActive &&
		store.offeringId === selectedOfferingId.value &&
		store.hasLoadedRuns &&
		store.isRecoverableRun &&
		!isBusy.value,
);

/* =========================
   SAVED RUNS
========================= */

const runOptions = computed(() =>
	store.runs.map((item) => ({
		label: `${formatDate(item.run.generatedAt)} — ${item.run.suggestedCount} applicants`,
		value: item.run.id,
	})),
);

const selectedRunId = computed(() => store.selectedRun?.run.id ?? "");

async function changeRun(runId: string | undefined) {
	if (!runId || !selectedOfferingId.value || isBusy.value) {
		return;
	}

	await store.fetchRun(selectedOfferingId.value, runId);
}

/* =========================
   WATCH OFFERINGS
========================= */

watch(
	filteredOfferings,
	(offerings) => {
		const exists = offerings.some((item) => item.id === selectedOfferingId.value);

		if (!exists) {
			selectedOfferingId.value =
				offerings.find((item) => !item.isActive && !item.isArchived)?.id ?? offerings[0]?.id ?? "";
		}
	},
	{ immediate: true },
);

watch(
	selectedOfferingId,
	async (id) => {
		search.value = "";

		priorityFilter.value = "all";

		page.value = 1;

		applicantRefreshWarning.value = "";

		if (!id) {
			store.reset();

			return;
		}

		await store.fetchRuns(id);
	},
	{ immediate: true },
);

/* =========================
   STATISTICS
========================= */

const statistics = computed(() => [
	{
		label: "Total Ranked",
		value: store.totalSuggested,
		icon: "i-lucide-users",
		color: "text-blue-600 dark:text-blue-400",
		background: "bg-blue-50 dark:bg-blue-950/40",
	},
	{
		label: "3 Priority Points",
		value: store.threePriorityCount,
		icon: "i-lucide-award",
		color: "text-green-600 dark:text-green-400",
		background: "bg-green-50 dark:bg-green-950/40",
	},
	{
		label: "2 Priority Points",
		value: store.twoPriorityCount,
		icon: "i-lucide-shield-check",
		color: "text-indigo-600 dark:text-indigo-400",
		background: "bg-indigo-50 dark:bg-indigo-950/40",
	},
	{
		label: "1 Priority Point",
		value: store.onePriorityCount,
		icon: "i-lucide-user-check",
		color: "text-amber-600 dark:text-amber-400",
		background: "bg-amber-50 dark:bg-amber-950/40",
	},
	{
		label: "0 Priority Points",
		value: store.zeroPriorityCount,
		icon: "i-lucide-user-round",
		color: "text-slate-600 dark:text-slate-400",
		background: "bg-slate-100 dark:bg-slate-800",
	},
]);

/* =========================
   HELPERS
========================= */

function formatDate(value?: string | null) {
	if (!value) return "—";

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return "—";
	}

	return date.toLocaleString("en-PH", {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

function getApplicantName(item: EligibilitySuggestion) {
	const applicant = item.application;

	return [applicant.lastName, applicant.firstName, applicant.middleName].filter(Boolean).join(", ");
}

function getCourse(item: EligibilitySuggestion) {
	return item.application.course?.abbreviation || item.application.course?.name || "—";
}

function getProofLabel(proof: string) {
	const labels: Record<string, string> = {
		fourPs: "4Ps",
		ip: "IP",
		pwd: "PWD",

		// Historical proof names.
		fourPsUrl: "4Ps (Historical)",
		ipUrl: "IP (Historical)",
		pwdUrl: "PWD (Historical)",
	};

	return labels[proof] ?? proof;
}

function getProofColor(proof: string) {
	switch (proof) {
		case "fourPs":
		case "fourPsUrl":
			return "success";

		case "ip":
		case "ipUrl":
			return "info";

		case "pwd":
		case "pwdUrl":
			return "warning";

		default:
			return "neutral";
	}
}

function getPriorityColor(count: number) {
	switch (count) {
		case 3:
			return "success";

		case 2:
			return "info";

		case 1:
			return "warning";

		default:
			return "neutral";
	}
}

function getStatusColor(status: string) {
	switch (status) {
		case "approved":
		case "accepted":
			return "success";

		case "under_review":
			return "info";

		case "pending":
			return "warning";

		case "rejected":
			return "error";

		default:
			return "neutral";
	}
}

function getStatusLabel(status: string) {
	return status.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

/* =========================
   FILTERS
========================= */

const priorityOptions = [
	{
		label: "All Priority Points",
		value: "all",
	},
	{
		label: "3 Priority Points",
		value: "3",
	},
	{
		label: "2 Priority Points",
		value: "2",
	},
	{
		label: "1 Priority Point",
		value: "1",
	},
	{
		label: "0 Priority Points",
		value: "0",
	},
];

const pageSizeOptions = [
	{ label: "10 per page", value: 10 },
	{ label: "20 per page", value: 20 },
	{ label: "50 per page", value: 50 },
	{ label: "100 per page", value: 100 },
];

const filteredSuggestions = computed(() => {
	const keyword = search.value.trim().toLowerCase();

	return store.suggestions.filter((item) => {
		const matchesPriority =
			priorityFilter.value === "all" || item.priorityCount === Number(priorityFilter.value);

		const searchableText = [
			getApplicantName(item),
			item.application.email,
			getCourse(item),
			String(item.rank),
		]
			.filter(Boolean)
			.join(" ")
			.toLowerCase();

		const matchesSearch = !keyword || searchableText.includes(keyword);

		return matchesPriority && matchesSearch;
	});
});

const paginatedSuggestions = computed(() => {
	const start = (page.value - 1) * pageSize.value;

	return filteredSuggestions.value.slice(start, start + pageSize.value);
});

const totalPages = computed(() =>
	Math.max(1, Math.ceil(filteredSuggestions.value.length / pageSize.value)),
);

const firstDisplayed = computed(() =>
	filteredSuggestions.value.length ? (page.value - 1) * pageSize.value + 1 : 0,
);

const lastDisplayed = computed(() =>
	Math.min(page.value * pageSize.value, filteredSuggestions.value.length),
);

watch([search, priorityFilter, pageSize], () => {
	page.value = 1;
});

watch(totalPages, (value) => {
	if (page.value > value) {
		page.value = value;
	}
});

watch(selectedRunId, () => {
	page.value = 1;
});

/* =========================
   TABLE COLUMNS
========================= */

const columns: TableColumn<EligibilitySuggestion>[] = [
	{
		accessorKey: "rank",

		header: "Rank",

		cell: ({ row }) =>
			h(
				"span",
				{
					class: "font-semibold tabular-nums text-slate-900 dark:text-white",
				},
				String(row.original.rank),
			),
	},
	{
		id: "applicant",

		header: "Applicant",

		cell: ({ row }) =>
			h(
				"div",
				{
					class: "min-w-40",
				},
				[
					h(
						"p",
						{
							class: "font-medium text-slate-900 dark:text-white",
						},
						getApplicantName(row.original),
					),

					h(
						"p",
						{
							class: "max-w-56 truncate text-xs text-slate-500",
						},
						row.original.application.email ?? "—",
					),
				],
			),
	},
	{
		id: "course",

		header: "Course",

		cell: ({ row }) => getCourse(row.original),
	},
	{
		id: "yearLevel",

		header: "Year Level",

		cell: ({ row }) => String(row.original.application.yearLevel ?? "—"),
	},
	{
		accessorKey: "priorityCount",

		header: "Priority Points",

		cell: ({ row }) =>
			h(
				UBadge,
				{
					color: getPriorityColor(row.original.priorityCount),

					variant: "soft",
				},
				() => `${row.original.priorityCount} / 3`,
			),
	},
	{
		accessorKey: "priorityProofs",

		header: "Priority Categories",

		cell: ({ row }) => {
			const proofs = row.original.priorityProofs ?? [];

			if (!proofs.length) {
				return h(
					UBadge,
					{
						color: "neutral",
						variant: "soft",
					},
					() => "No Priority",
				);
			}

			return h(
				"div",
				{
					class: "flex flex-wrap gap-1",
				},
				proofs.map((proof) =>
					h(
						UBadge,
						{
							key: proof,

							color: getProofColor(proof),

							variant: "soft",
						},
						() => getProofLabel(proof),
					),
				),
			);
		},
	},
	{
		id: "status",

		header: "Status",

		cell: ({ row }) => {
			const status = row.original.application.status;

			return h(
				UBadge,
				{
					color: getStatusColor(status),

					variant: "soft",
				},
				() => getStatusLabel(status),
			);
		},
	},
];

/* =========================
   REFRESH APPLICANTS
========================= */

async function refreshApplicants() {
	applicantRefreshWarning.value = "";

	try {
		const result = await applicationStore.fetchApplications();

		if (result === false) {
			throw new Error("Unable to refresh applicants.");
		}
	} catch {
		applicantRefreshWarning.value =
			"Unable to refresh the applicant list. Refresh the Applicants page before reviewing or approving applications.";
	}
}

/* =========================
   REFRESH RECOMMENDATIONS
========================= */

async function refreshRecommendations() {
	if (!selectedOfferingId.value || isBusy.value) {
		return;
	}

	await store.fetchRuns(selectedOfferingId.value);

	await refreshApplicants();
}

/* =========================
   CONFIRMATION MODAL
========================= */

function openConfirmation(action: "generate" | "regenerate") {
	if (action === "generate" && !canGenerate.value) {
		return;
	}

	if (action === "regenerate" && !canRegenerate.value) {
		return;
	}

	confirmAction.value = action;

	showConfirmModal.value = true;
}

const confirmationTitle = computed(() =>
	confirmAction.value === "generate" ? "Generate Recommendations" : "Regenerate Recommendations",
);

const confirmationDescription = computed(() =>
	confirmAction.value === "generate"
		? "Generate and save the ranking of all pending applicants, including applicants with zero priority points."
		: "Replace the existing ranking to recover applicants excluded by the previous minimum priority requirement.",
);

/* =========================
   EXECUTE ACTION
========================= */

async function executeAction() {
	if (isBusy.value || !selectedOfferingId.value) {
		return;
	}

	const action = confirmAction.value;

	if (action === "generate" && !canGenerate.value) {
		return;
	}

	if (action === "regenerate" && !canRegenerate.value) {
		return;
	}

	const id = selectedOfferingId.value;

	const runId = selectedRunId.value;

	isSubmitting.value = true;

	applicantRefreshWarning.value = "";

	try {
		const result =
			action === "generate"
				? await store.generateSuggestions(id)
				: await store.regenerateSuggestions(id, runId);

		// Refresh applicants even after an uncertain
		// write failure because the server may have
		// committed the operation.

		await refreshApplicants();

		if (!result) {
			showConfirmModal.value = false;

			toast.add({
				title: "Unable to confirm operation",
				description:
					store.error?.message ||
					"Review the refreshed saved run before attempting another operation.",
				color: "warning",
			});

			return;
		}

		const refreshed = await store.fetchRuns(id);

		showConfirmModal.value = false;

		page.value = 1;

		search.value = "";

		priorityFilter.value = "all";

		toast.add({
			title: action === "generate" ? "Recommendations Generated" : "Recommendations Regenerated",

			description: `${result.run.suggestedCount} applicants have been ranked.`,

			color: "success",
		});

		if (!refreshed) {
			toast.add({
				title: "Refresh Required",
				description:
					"The ranking was saved, but the latest saved results could not be loaded. Use Refresh Results.",
				color: "warning",
			});
		}
	} finally {
		isSubmitting.value = false;
	}
}
</script>

<template>
	<div class="min-w-0 space-y-6">
		<!-- PROGRAM AND OFFERING FILTER -->

		<UCard>
			<div class="space-y-5">
				<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h2 class="font-semibold text-slate-900 dark:text-white">
							Scholarship Recommendations
						</h2>

						<p class="mt-1 text-sm text-slate-500">
							Select a scholarship program and offering to review its rankings.
						</p>
					</div>

					<UTabs
						v-model="selectedProgram"
						:items="programTabs"
						:content="false"
						:disabled="isBusy"
						class="w-full sm:w-48"
					/>
				</div>

				<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
					<UFormField label="Scholarship Offering">
						<USelect
							v-model="selectedOfferingId"
							:items="offeringOptions"
							:disabled="isBusy"
							placeholder="Select an offering"
							class="w-full"
						/>
					</UFormField>

					<UFormField label="Offering Status">
						<div class="flex h-9 items-center">
							<UBadge
								:color="offeringStatusColor"
								variant="soft"
								size="lg"
							>
								{{ offeringStatus }}
							</UBadge>
						</div>
					</UFormField>
				</div>

				<UAlert
					v-if="selectedOffering?.isActive"
					title="Offering is still open"
					description="Close the scholarship offering before generating or regenerating recommendations."
					icon="i-lucide-info"
					color="warning"
					variant="soft"
				/>

				<UAlert
					v-if="!filteredOfferings.length"
					title="No scholarship offerings"
					:description="`No offerings are available for ${selectedProgram}.`"
					color="neutral"
					variant="soft"
				/>

				<!-- ACTION BUTTONS -->

				<div
					v-if="selectedOffering"
					class="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
				>
					<UButton
						label="Refresh Results"
						icon="i-lucide-refresh-cw"
						color="neutral"
						variant="outline"
						:loading="store.isLoading"
						:disabled="isBusy"
						@click="refreshRecommendations"
					/>

					<UButton
						v-if="store.hasLoadedRuns && !store.hasExistingRun"
						label="Generate Recommendations"
						icon="i-lucide-list-ordered"
						color="primary"
						:loading="store.isGenerating"
						:disabled="!canGenerate"
						@click="openConfirmation('generate')"
					/>

					<UButton
						v-if="store.isRecoverableRun && !selectedOffering.isActive"
						label="Regenerate Recommendations"
						icon="i-lucide-refresh-cw"
						color="warning"
						variant="soft"
						:loading="store.isRegenerating"
						:disabled="!canRegenerate"
						@click="openConfirmation('regenerate')"
					/>
				</div>
			</div>
		</UCard>

		<!-- API ERROR -->

		<UAlert
			v-if="store.error"
			title="Recommendation Operation Notice"
			:description="store.error.message"
			icon="i-lucide-alert-circle"
			color="error"
			variant="soft"
		/>

		<UAlert
			v-if="applicantRefreshWarning"
			title="Applicant Refresh Required"
			:description="applicantRefreshWarning"
			color="warning"
			variant="soft"
		/>

		<!-- LOADING STATE -->

		<UCard v-if="store.isLoading || store.isGenerating || store.isRegenerating || isSubmitting">
			<div class="flex flex-col items-center justify-center gap-3 py-12">
				<UIcon
					name="i-lucide-loader-circle"
					class="size-8 animate-spin text-primary"
				/>

				<p class="text-sm font-medium text-slate-500">
					{{
						store.isRegenerating
							? "Regenerating recommendations..."
							: store.isGenerating
								? "Generating recommendations..."
								: "Loading recommendation information..."
					}}
				</p>
			</div>
		</UCard>

		<!-- SAVED RECOMMENDATIONS -->

		<template v-else-if="store.selectedRun">
			<!-- RECOVERY NOTICE -->

			<UAlert
				v-if="store.isRecoverableRun"
				title="Recommendation Recovery Available"
				description="This run was generated using the previous minimum priority count of 1. Applicants with zero priority points may have been excluded. Regenerate the recommendations to recover remaining candidates. Finalized applications will not be modified."
				icon="i-lucide-alert-triangle"
				color="warning"
				variant="soft"
			/>

			<!-- CURRENT CRITERIA NOTICE -->

			<UAlert
				v-else-if="store.isNewCriteria"
				title="Updated Ranking Criteria"
				description="This ranking uses priority counts from 3 to 0. Applicants without qualifying priority categories are included at the bottom of the ranking."
				icon="i-lucide-check-circle"
				color="success"
				variant="soft"
			/>

			<!-- HISTORICAL CRITERIA -->

			<UAlert
				v-else
				title="Historical Recommendation Run"
				description="This run was generated using historical eligibility criteria. Its saved ranking is preserved and is not eligible for zero-point recovery."
				icon="i-lucide-history"
				color="neutral"
				variant="soft"
			/>

			<!-- RUN INFORMATION -->

			<UCard>
				<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
					<UFormField label="Saved Run">
						<USelect
							:model-value="selectedRunId"
							:items="runOptions"
							:disabled="isBusy"
							class="w-full"
							@update:model-value="changeRun"
						/>
					</UFormField>

					<div>
						<p class="text-sm font-medium text-slate-500">Generated At</p>

						<p class="mt-2 text-sm font-semibold">
							{{ formatDate(store.selectedRun.run.generatedAt) }}
						</p>
					</div>

					<div>
						<p class="text-sm font-medium text-slate-500">Minimum Priority Count</p>

						<p class="mt-2 text-sm font-semibold">
							{{ store.selectedRun.run.criteriaSnapshot.minimumPriorityCount ?? "Historical" }}
						</p>
					</div>
				</div>
			</UCard>

			<!-- STATISTICS -->

			<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
				<div
					v-for="stat in statistics"
					:key="stat.label"
					class="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
				>
					<div class="flex flex-col gap-3">
						<div :class="['flex size-10 items-center justify-center rounded-lg', stat.background]">
							<UIcon
								:name="stat.icon"
								:class="['size-5', stat.color]"
							/>
						</div>

						<div>
							<p class="text-xs font-medium text-slate-500">
								{{ stat.label }}
							</p>

							<p class="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
								{{ stat.value }}
							</p>
						</div>
					</div>
				</div>
			</div>

			<!-- APPLICANTS TABLE -->

			<UCard>
				<template #header>
					<div class="space-y-4">
						<div>
							<h2 class="font-semibold text-slate-900 dark:text-white">Ranked Applicants</h2>

							<p class="mt-1 text-sm text-slate-500">
								Review the saved applicant ranking generated by the backend.
							</p>
						</div>

						<div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
							<UInput
								v-model="search"
								icon="i-lucide-search"
								placeholder="Search applicant..."
								class="w-full sm:flex-1"
							/>

							<USelect
								v-model="priorityFilter"
								:items="priorityOptions"
								class="w-full sm:w-48"
							/>

							<USelect
								v-model="pageSize"
								:items="pageSizeOptions"
								class="w-full sm:w-36"
							/>
						</div>
					</div>
				</template>

				<!-- TABLE -->

				<div class="min-w-0 overflow-x-auto">
					<UTable
						:data="paginatedSuggestions"
						:columns="columns"
						class="min-w-full"
					/>
				</div>

				<!-- EMPTY STATE -->

				<div
					v-if="!filteredSuggestions.length"
					class="flex flex-col items-center gap-2 py-8 text-center"
				>
					<UIcon
						name="i-lucide-users"
						class="size-8 text-slate-400"
					/>

					<p class="text-sm font-medium text-slate-600 dark:text-slate-300">No applicants found</p>

					<p class="text-xs text-slate-500">
						The saved ranking is empty or no applicants match your filters.
					</p>
				</div>

				<!-- PAGINATION -->

				<template #footer>
					<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
						<p class="text-sm text-slate-500">
							Showing
							{{ firstDisplayed }}
							to
							{{ lastDisplayed }}
							of
							{{ filteredSuggestions.length }}
							applicants
						</p>

						<UPagination
							v-if="filteredSuggestions.length > pageSize"
							v-model:page="page"
							:total="filteredSuggestions.length"
							:items-per-page="pageSize"
							:sibling-count="1"
						/>
					</div>
				</template>
			</UCard>
		</template>

		<!-- NO SAVED RUN -->

		<UCard v-else-if="selectedOffering && store.hasLoadedRuns && !store.hasExistingRun">
			<div class="flex flex-col items-center justify-center gap-3 py-12 text-center">
				<div
					class="flex size-14 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800"
				>
					<UIcon
						name="i-lucide-list-ordered"
						class="size-7 text-slate-500"
					/>
				</div>

				<h3 class="font-semibold text-slate-900 dark:text-white">No Recommendations Generated</h3>

				<p class="max-w-md text-sm text-slate-500">
					{{
						selectedOffering.isActive
							? "Close this scholarship offering before generating recommendations."
							: "Generate recommendations to rank all pending applicants based on their qualifying priority categories."
					}}
				</p>

				<UButton
					v-if="!selectedOffering.isActive"
					label="Generate Recommendations"
					icon="i-lucide-list-ordered"
					:disabled="!canGenerate"
					@click="openConfirmation('generate')"
				/>
			</div>
		</UCard>

		<!-- CONFIRMATION MODAL -->

		<UModal
			v-model:open="showConfirmModal"
			:title="confirmationTitle"
			:description="confirmationDescription"
			:dismissible="!isBusy"
		>
			<template #body>
				<div class="space-y-4">
					<UAlert
						v-if="confirmAction === 'regenerate'"
						title="Existing Ranking Will Be Replaced"
						description="The previous ranking will not be retained as a separate history entry. Approved and rejected applications, payouts, and budget reservations will not be modified."
						icon="i-lucide-alert-triangle"
						color="warning"
						variant="soft"
					/>

					<UAlert
						v-else
						title="One Saved Run Per Offering"
						description="Generation saves the ranking and moves pending applicants to under review. Even an empty ranking may be saved."
						icon="i-lucide-info"
						color="info"
						variant="soft"
					/>

					<div class="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800">
						<div class="flex justify-between gap-3">
							<span class="text-slate-500"> Program </span>

							<span class="font-medium">
								{{ selectedProgram }}
							</span>
						</div>

						<div class="mt-2 flex justify-between gap-3">
							<span class="text-slate-500"> Academic Year </span>

							<span class="font-medium">
								{{ selectedOffering?.schoolYear }}
							</span>
						</div>

						<div
							v-if="confirmAction === 'regenerate'"
							class="mt-2 flex justify-between gap-3"
						>
							<span class="text-slate-500"> Current Ranked Applicants </span>

							<span class="font-medium">
								{{ store.totalSuggested }}
							</span>
						</div>
					</div>

					<p class="text-sm text-slate-500">Are you sure you want to continue?</p>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="isBusy"
						@click="showConfirmModal = false"
					/>

					<UButton
						:label="confirmAction === 'generate' ? 'Generate' : 'Regenerate'"
						:color="confirmAction === 'regenerate' ? 'warning' : 'primary'"
						:loading="isBusy"
						:disabled="isBusy"
						@click="executeAction"
					/>
				</div>
			</template>
		</UModal>
	</div>
</template>
