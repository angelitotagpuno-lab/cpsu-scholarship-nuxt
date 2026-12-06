<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { h, resolveComponent, computed, ref, onMounted } from "vue";

import type { ScholarshipProgram } from "~/types/scholarship";
import type { ScholarshipOffering } from "~/types/scholarship-offering";

import { useScholarshipStore } from "~/stores/scholarship.store";
import { useScholarshipOfferingStore } from "~/stores/scholarship-offering.store";

import AddModal from "./components/add-modal.vue";
import EditModal from "./components/edit-modal.vue";
import DeleteModal from "./components/delete-modal.vue";

import AddOfferingModal from "./offerings/components/add-modal.vue";
import EditOfferingModal from "./offerings/components/edit-modal.vue";
import DeleteOfferingModal from "./offerings/components/delete-modal.vue";

definePageMeta({
	layout: "admin",
});

const store = useScholarshipStore();
const offeringStore = useScholarshipOfferingStore();
const overlay = useOverlay();

/* =========================
   PROGRAM MODALS
========================= */

const addModal = overlay.create(AddModal);
const editModal = overlay.create(EditModal);
const deleteModal = overlay.create(DeleteModal);

/* =========================
   OFFERING MODALS
========================= */

const addOfferingModal = overlay.create(AddOfferingModal);
const editOfferingModal = overlay.create(EditOfferingModal);
const deleteOfferingModal = overlay.create(DeleteOfferingModal);

/* =========================
   SELECTED PROGRAM
========================= */

const selectedProgram = ref<ScholarshipProgram | null>(null);
const selectedOfferingId = ref<string | null>(null);

/* =========================
   OFFERING STATUS FILTER
========================= */

type OfferingFilter = "all" | "open" | "closed" | "archived";

const offeringFilter = ref<OfferingFilter>("all");

/* =========================
   PROGRAM ACTIONS
========================= */

async function openAdd() {
	const res = await addModal.open();

	if (res) {
		await store.fetchAll();
	}
}

async function openEdit(program: ScholarshipProgram) {
	const res = await editModal.open({
		data: program,
	});

	if (res) {
		await store.fetchAll();

		if (selectedProgram.value?.id === program.id) {
			selectedProgram.value = store.items.find((p) => p.id === program.id) ?? selectedProgram.value;
		}
	}
}

async function openDelete(program: ScholarshipProgram) {
	const res = await deleteModal.open({
		data: program,
	});

	if (res) {
		if (selectedProgram.value?.id === program.id) {
			selectedProgram.value = null;
			selectedOfferingId.value = null;
			offeringFilter.value = "all";
		}

		await store.fetchAll();
	}
}

/* =========================
   SELECT PROGRAM
========================= */

async function selectProgram(program: ScholarshipProgram) {
	selectedProgram.value = program;
	selectedOfferingId.value = null;
	offeringFilter.value = "all";

	await offeringStore.getAllOfferings();
}

/* =========================
   REFRESH OFFERINGS
========================= */

async function refreshOfferings() {
	await offeringStore.getAllOfferings();
}

/* =========================
   ADD OFFERING
========================= */

async function openAddOffering() {
	if (!selectedProgram.value) return;

	const res = await addOfferingModal.open({
		programId: selectedProgram.value.id,
	});

	if (res) {
		offeringFilter.value = "all";

		await refreshOfferings();
	}
}

/* =========================
   EDIT OFFERING
========================= */

async function openEditOffering(offering: ScholarshipOffering) {
	if (offering.isArchived) return;

	selectedOfferingId.value = offering.id;

	const res = await editOfferingModal.open({
		data: offering,
	});

	if (res) {
		await refreshOfferings();
	}
}

/* =========================
   CLOSE / ARCHIVE OFFERING
========================= */

async function openOfferingStatusAction(offering: ScholarshipOffering) {
	if (offering.isArchived) return;

	selectedOfferingId.value = offering.id;

	const wasOpen = offering.isActive;

	const res = await deleteOfferingModal.open({
		data: offering,
	});

	if (res) {
		offeringFilter.value = wasOpen ? "closed" : "archived";

		await refreshOfferings();
	}
}

/* =========================
   PROGRAM OFFERINGS
========================= */

const programOfferings = computed<ScholarshipOffering[]>(() => {
	if (!selectedProgram.value) return [];

	return offeringStore.offerings.filter(
		(offering) => offering.scholarshipProgramId === selectedProgram.value?.id,
	);
});

/* =========================
   OFFERING STATUS GROUPS
========================= */

const openOfferings = computed(() =>
	programOfferings.value.filter((offering) => offering.isActive && !offering.isArchived),
);

const closedOfferings = computed(() =>
	programOfferings.value.filter((offering) => !offering.isActive && !offering.isArchived),
);

const archivedOfferings = computed(() =>
	programOfferings.value.filter((offering) => offering.isArchived),
);

/* =========================
   FILTERED OFFERINGS
========================= */

const filteredOfferings = computed<ScholarshipOffering[]>(() => {
	switch (offeringFilter.value) {
		case "open":
			return openOfferings.value;

		case "closed":
			return closedOfferings.value;

		case "archived":
			return archivedOfferings.value;

		default:
			return programOfferings.value;
	}
});

/* =========================
   OFFERING FILTER BUTTONS
========================= */

const offeringFilters = computed(() => [
	{
		label: "All Offerings",
		value: "all" as const,
		icon: "i-lucide-list",
		count: programOfferings.value.length,
	},
	{
		label: "Open",
		value: "open" as const,
		icon: "i-lucide-lock-open",
		count: openOfferings.value.length,
	},
	{
		label: "Closed",
		value: "closed" as const,
		icon: "i-lucide-lock",
		count: closedOfferings.value.length,
	},
	{
		label: "Archived",
		value: "archived" as const,
		icon: "i-lucide-archive",
		count: archivedOfferings.value.length,
	},
]);

/* =========================
   EMPTY STATE MESSAGE
========================= */

const offeringEmptyMessage = computed(() => {
	switch (offeringFilter.value) {
		case "open":
			return "No open offerings found.";

		case "closed":
			return "No closed offerings found.";

		case "archived":
			return "No archived offerings found.";

		default:
			return "No scholarship offerings found.";
	}
});

/* =========================
   CURRENCY FORMATTER
========================= */

function formatCurrency(value: string | number): string {
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(Number(value));
}

/* =========================
   PROGRAM TABLE
========================= */

const columns: TableColumn<ScholarshipProgram>[] = [
	{
		accessorKey: "name",
		header: "Name",
		cell: ({ row }) => {
			const name = row.original.name;

			return h(
				"div",
				{
					class: "max-w-[150px] truncate font-medium text-slate-900 dark:text-white",
					title: name,
				},
				name,
			);
		},
	},
	{
		accessorKey: "description",
		header: "Description",
		cell: ({ row }) => {
			const description = row.original.description || "—";

			return h(
				"div",
				{
					class:
						"w-[180px] sm:w-[250px] lg:w-[320px] truncate text-sm text-slate-600 dark:text-slate-400",
					title: description,
				},
				description,
			);
		},
	},
	{
		accessorKey: "createdAt",
		header: "Created At",
		cell: ({ row }) => {
			const date = row.original.createdAt;

			if (!date) return "—";

			return h(
				"span",
				{
					class: "whitespace-nowrap text-sm",
				},
				new Date(date).toLocaleDateString("en-PH", {
					year: "numeric",
					month: "short",
					day: "numeric",
				}),
			);
		},
	},
	{
		accessorKey: "isArchived",
		header: "Status",
		cell: ({ row }) => {
			const active = !row.original.isArchived;

			return h(
				"span",
				{
					class: active
						? "inline-flex whitespace-nowrap rounded-md bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
						: "inline-flex whitespace-nowrap rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300",
				},
				active ? "ACTIVE" : "ARCHIVED",
			);
		},
	},
	{
		id: "actions",
		header: "Actions",
		cell: ({ row }) => {
			const program = row.original;
			const UButton = resolveComponent("UButton");

			return h(
				"div",
				{
					class: "flex items-center gap-2 whitespace-nowrap",
				},
				[
					h(
						UButton,
						{
							size: "xs",
							color: "primary",
							variant: "soft",
							icon: "i-lucide-pencil",
							onClick: () => openEdit(program),
						},
						() => "Edit",
					),

					h(
						UButton,
						{
							size: "xs",
							color: "error",
							variant: "soft",
							icon: "i-lucide-trash-2",
							onClick: () => openDelete(program),
						},
						() => "Delete",
					),

					h(
						UButton,
						{
							size: "xs",
							color: "neutral",
							variant: "soft",
							icon: "i-lucide-folder-open",
							onClick: () => selectProgram(program),
						},
						() => "View Offerings",
					),
				],
			);
		},
	},
];

/* =========================
   OFFERING TABLE
========================= */

const offeringColumns: TableColumn<ScholarshipOffering>[] = [
	{
		accessorKey: "schoolYear",
		header: "School Year",
		cell: ({ row }) =>
			h(
				"span",
				{
					class: "whitespace-nowrap font-medium text-slate-900 dark:text-white",
				},
				row.original.schoolYear,
			),
	},
	{
		accessorKey: "totalBudget",
		header: "Total Budget",
		cell: ({ row }) =>
			h(
				"span",
				{
					class: "whitespace-nowrap tabular-nums",
				},
				formatCurrency(row.original.totalBudget),
			),
	},
	{
		accessorKey: "amountPerSemester",
		header: "Per Semester",
		cell: ({ row }) =>
			h(
				"span",
				{
					class: "whitespace-nowrap tabular-nums",
				},
				formatCurrency(row.original.amountPerSemester),
			),
	},
	{
		accessorKey: "pwdAdditional",
		header: "PWD Additional",
		cell: ({ row }) =>
			h(
				"span",
				{
					class: "whitespace-nowrap tabular-nums",
				},
				formatCurrency(row.original.pwdAdditional),
			),
	},
	{
		accessorKey: "isActive",
		header: "Status",
		cell: ({ row }) => {
			const offering = row.original;

			const label = offering.isArchived ? "ARCHIVED" : offering.isActive ? "OPEN" : "CLOSED";

			const color = offering.isArchived
				? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
				: offering.isActive
					? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300"
					: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300";

			return h(
				"span",
				{
					class: `inline-flex whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${color}`,
				},
				label,
			);
		},
	},
	{
		id: "actions",
		header: "Actions",
		cell: ({ row }) => {
			const offering = row.original;
			const UButton = resolveComponent("UButton");

			/* =========================
			   ARCHIVED OFFERING
			========================= */

			if (offering.isArchived) {
				return h(
					"div",
					{
						class: "flex items-center gap-2 whitespace-nowrap",
					},
					[
						h(resolveComponent("UIcon"), {
							name: "i-lucide-lock",
							class: "size-4 text-slate-400",
						}),

						h(
							"span",
							{
								class: "text-xs font-medium text-slate-500 dark:text-slate-400",
							},
							"Read-only",
						),
					],
				);
			}

			/* =========================
			   OPEN OFFERING
			========================= */

			if (offering.isActive) {
				return h(
					"div",
					{
						class: "flex items-center gap-2 whitespace-nowrap",
					},
					[
						h(
							UButton,
							{
								size: "xs",
								variant: "soft",
								color: "success",
								icon: "i-lucide-file-pen-line",
								to: `/admin/scholarship/forms/${encodeURIComponent(offering.id)}`,
							},
							() => "Forms",
						),

						h(
							UButton,
							{
								size: "xs",
								variant: "soft",
								color: "primary",
								icon: "i-lucide-pencil",
								disabled: offeringStore.isLoading,
								onClick: () => openEditOffering(offering),
							},
							() => "Edit",
						),

						h(
							UButton,
							{
								size: "xs",
								variant: "soft",
								color: "warning",
								icon: "i-lucide-lock",
								disabled: offeringStore.isLoading,
								onClick: () => openOfferingStatusAction(offering),
							},
							() => "Close",
						),
					],
				);
			}

			/* =========================
			   CLOSED OFFERING
			========================= */

			return h(
				"div",
				{
					class: "flex items-center gap-2 whitespace-nowrap",
				},
				[
					h(
						UButton,
						{
							size: "xs",
							variant: "soft",
							color: "primary",
							icon: "i-lucide-pencil",
							disabled: offeringStore.isLoading,
							onClick: () => openEditOffering(offering),
						},
						() => "Edit",
					),

					h(
						UButton,
						{
							size: "xs",
							variant: "soft",
							color: "neutral",
							icon: "i-lucide-archive",
							disabled: offeringStore.isLoading,
							onClick: () => openOfferingStatusAction(offering),
						},
						() => "Archive",
					),
				],
			);
		},
	},
];

/* =========================
   TABLE UI
========================= */

const tableUi = {
	root: "relative w-full min-w-0 overflow-x-auto",
	base: "w-full border-separate border-spacing-0",
	thead: "bg-slate-50 dark:bg-slate-800/50",
	th: "whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300",
	td: "whitespace-nowrap px-4 py-3 align-middle text-sm",
};

/* =========================
   INITIAL LOAD
========================= */

onMounted(async () => {
	await store.fetchAll();
});
</script>

<template>
	<div
		class="h-full w-full min-w-0 max-w-full space-y-6 overflow-x-hidden overflow-y-auto bg-slate-50 p-3 sm:p-6 dark:bg-slate-950"
	>
		<!-- PAGE HEADER -->
		<div
			class="rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
		>
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex min-w-0 items-center gap-3">
					<UDashboardSidebarCollapse class="hidden lg:inline-flex" />

					<div class="min-w-0">
						<h1 class="text-xl font-bold text-slate-900 dark:text-white">Scholarship Management</h1>

						<p class="text-sm text-slate-500 dark:text-slate-400">
							Manage programs and their offerings
						</p>
					</div>
				</div>

				<UButton
					color="primary"
					icon="i-lucide-plus-circle"
					class="shrink-0 bg-emerald-600 hover:bg-emerald-700"
					@click="openAdd"
				>
					Add Program
				</UButton>
			</div>
		</div>

		<!-- SCHOLARSHIP PROGRAMS -->
		<UCard
			class="w-full min-w-0 max-w-full overflow-hidden bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
			:ui="{
				body: 'min-w-0 p-4 sm:p-5',
			}"
		>
			<div class="mb-4 flex items-center justify-between gap-3">
				<div class="min-w-0">
					<h2 class="font-semibold text-slate-900 dark:text-white">Scholarship Programs</h2>

					<p class="text-sm text-slate-500 dark:text-slate-400">
						Click a program to view its offerings
					</p>
				</div>

				<UBadge
					color="neutral"
					variant="soft"
					size="sm"
					class="shrink-0"
				>
					{{ store.items.length }} Programs
				</UBadge>
			</div>

			<!-- PROGRAM API ERROR -->
			<UAlert
				v-if="store.error"
				class="mb-4"
				icon="i-lucide-circle-alert"
				color="error"
				variant="soft"
				title="Scholarship Programs Error"
				:description="store.error"
			/>

			<!-- PROGRAM TABLE -->
			<div
				class="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"
			>
				<UTable
					:data="store.items"
					:columns="columns"
					:loading="store.loading"
					:ui="tableUi"
					class="w-full min-w-0"
				>
					<template #empty>
						<div class="flex flex-col items-center justify-center gap-2 py-10">
							<UIcon
								name="i-lucide-graduation-cap"
								class="size-8 text-slate-400"
							/>

							<p class="text-sm text-slate-500 dark:text-slate-400">
								No scholarship programs found.
							</p>
						</div>
					</template>
				</UTable>
			</div>

			<!-- PROGRAM TABLE FOOTER -->
			<div class="mt-3 flex items-center justify-between gap-2">
				<p class="text-xs text-slate-500 dark:text-slate-400">
					Showing {{ store.items.length }} scholarship programs
				</p>

				<UButton
					size="xs"
					color="neutral"
					variant="ghost"
					icon="i-lucide-refresh-cw"
					:loading="store.loading"
					:disabled="store.loading"
					@click="store.fetchAll()"
				>
					Refresh
				</UButton>
			</div>
		</UCard>

		<!-- SCHOLARSHIP OFFERINGS -->
		<UCard
			class="w-full min-w-0 max-w-full overflow-hidden bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
			:ui="{
				body: 'min-w-0 p-4 sm:p-5',
			}"
		>
			<!-- OFFERINGS HEADER -->
			<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div class="min-w-0">
					<div class="flex flex-wrap items-center gap-2">
						<h2 class="font-semibold text-slate-900 dark:text-white">Offerings</h2>

						<span
							v-if="selectedProgram"
							:title="selectedProgram.name"
							class="max-w-[200px] truncate rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200"
						>
							{{ selectedProgram.name }}
						</span>
					</div>

					<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
						Manage open, closed, and archived scholarship offerings.
					</p>
				</div>

				<UButton
					color="primary"
					icon="i-lucide-plus-circle"
					class="shrink-0 bg-emerald-600 hover:bg-emerald-700"
					:disabled="!selectedProgram || offeringStore.isLoading"
					@click="openAddOffering"
				>
					Add Offering
				</UButton>
			</div>

			<!-- OFFERING API ERROR -->
			<UAlert
				v-if="offeringStore.errorMessage"
				class="mb-4"
				icon="i-lucide-circle-alert"
				color="error"
				variant="soft"
				title="Offering Error"
				:description="offeringStore.errorMessage"
			/>

			<!-- NO PROGRAM SELECTED -->
			<div
				v-if="!selectedProgram"
				class="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700"
			>
				<UIcon
					name="i-lucide-folder-open"
					class="mx-auto mb-2 size-8 text-slate-400"
				/>

				<p>Select a program to view its offerings</p>
			</div>

			<!-- SELECTED PROGRAM OFFERINGS -->
			<template v-else>
				<!-- STATUS FILTERS -->
				<div class="mb-4 grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-4">
					<UButton
						v-for="filter in offeringFilters"
						:key="filter.value"
						:color="offeringFilter === filter.value ? 'primary' : 'neutral'"
						:variant="offeringFilter === filter.value ? 'solid' : 'outline'"
						:aria-pressed="offeringFilter === filter.value"
						class="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-2.5"
						@click="offeringFilter = filter.value"
					>
						<span class="flex min-w-0 items-center gap-2">
							<UIcon
								:name="filter.icon"
								class="size-4 shrink-0"
							/>

							<span class="truncate text-sm">
								{{ filter.label }}
							</span>
						</span>

						<UBadge
							color="neutral"
							variant="soft"
							size="sm"
							class="shrink-0"
						>
							{{ filter.count }}
						</UBadge>
					</UButton>
				</div>

				<!-- OPEN OFFERINGS NOTICE -->
				<UAlert
					v-if="offeringFilter === 'open'"
					class="mb-4"
					color="success"
					variant="soft"
					icon="i-lucide-lock-open"
					title="Open Offerings"
					description="These offerings are currently accepting student applications. Close an offering before generating eligibility suggestions."
				/>

				<!-- CLOSED OFFERINGS NOTICE -->
				<UAlert
					v-else-if="offeringFilter === 'closed'"
					class="mb-4"
					color="warning"
					variant="soft"
					icon="i-lucide-lock"
					title="Closed Offerings"
					description="These offerings are no longer accepting new applications. Existing applicants are retained for eligibility recommendations and manual review. Closed offerings cannot be reopened."
				/>

				<!-- ARCHIVED OFFERINGS NOTICE -->
				<UAlert
					v-else-if="offeringFilter === 'archived'"
					class="mb-4"
					color="neutral"
					variant="soft"
					icon="i-lucide-archive"
					title="Archived Offerings"
					description="These offerings are retained for historical records. Archived offerings are read-only and cannot accept new applications."
				/>

				<!-- OFFERINGS TABLE -->
				<div
					class="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800"
				>
					<UTable
						:data="filteredOfferings"
						:columns="offeringColumns"
						:loading="offeringStore.isLoading"
						:ui="tableUi"
						class="w-full min-w-0"
					>
						<template #empty>
							<div class="flex flex-col items-center justify-center gap-2 py-10">
								<UIcon
									:name="
										offeringFilter === 'archived'
											? 'i-lucide-archive'
											: offeringFilter === 'closed'
												? 'i-lucide-lock'
												: 'i-lucide-folder-open'
									"
									class="size-8 text-slate-400"
								/>

								<p class="text-sm text-slate-500 dark:text-slate-400">
									{{ offeringEmptyMessage }}
								</p>
							</div>
						</template>
					</UTable>
				</div>

				<!-- OFFERING COUNT -->
				<div class="mt-3 flex flex-wrap items-center justify-between gap-2">
					<p class="text-xs text-slate-500 dark:text-slate-400">
						Showing {{ filteredOfferings.length }} of {{ programOfferings.length }} offerings
					</p>

					<UButton
						size="xs"
						color="neutral"
						variant="ghost"
						icon="i-lucide-refresh-cw"
						:loading="offeringStore.isLoading"
						:disabled="offeringStore.isLoading"
						@click="refreshOfferings"
					>
						Refresh Offerings
					</UButton>
				</div>
			</template>
		</UCard>
	</div>
</template>
