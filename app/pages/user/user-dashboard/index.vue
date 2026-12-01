<script setup lang="ts">
import { ref, computed } from "vue";
import type { TableColumn } from "@nuxt/ui";

definePageMeta({
	layout: "user-header",
});

type ApprovedScholar = {
	no: number;
	lastName: string;
	firstName: string;
	middleInitial: string;
	scholarshipType: "TES" | "TDP" | "Unknown";
	schoolYear: string;
};

type ProgramFilter = "all" | "TES" | "TDP";

const search = ref("");
const activeFilter = ref<ProgramFilter>("all");

// Awaiting a student-accessible approved scholars API.
// Do not use the admin applications endpoint here.
const scholars = ref<ApprovedScholar[]>([]);

const isListAvailable = ref(false);
const isLoading = ref(false);
const errorMessage = ref<string | null>(null);

/* =========================
	 STATISTICS
========================= */

const totalScholars = computed(() => scholars.value.length);

const totalTES = computed(
	() => scholars.value.filter((scholar) => scholar.scholarshipType === "TES").length,
);

const totalTDP = computed(
	() => scholars.value.filter((scholar) => scholar.scholarshipType === "TDP").length,
);

/* =========================
	 PROGRAM FILTERS
========================= */

const filters: {
	label: string;
	value: ProgramFilter;
}[] = [
	{
		label: "All Scholars",
		value: "all",
	},
	{
		label: "TES",
		value: "TES",
	},
	{
		label: "TDP",
		value: "TDP",
	},
];

/* =========================
	 SEARCH AND FILTER
========================= */

const filteredScholars = computed(() => {
	const query = search.value.trim().toLowerCase();

	return scholars.value.filter((scholar) => {
		const matchesProgram =
			activeFilter.value === "all" || scholar.scholarshipType === activeFilter.value;

		const matchesSearch =
			!query ||
			[
				scholar.lastName,
				scholar.firstName,
				scholar.middleInitial,
				scholar.scholarshipType,
				scholar.schoolYear,
			]
				.join(" ")
				.toLowerCase()
				.includes(query);

		return matchesProgram && matchesSearch;
	});
});

const numberedScholars = computed(() =>
	filteredScholars.value.map((scholar, index) => ({
		...scholar,
		no: index + 1,
	})),
);

/* =========================
	 TABLE COLUMNS
========================= */

const columns: TableColumn<ApprovedScholar>[] = [
	{
		accessorKey: "no",
		header: "No.",
	},
	{
		accessorKey: "scholarshipType",
		header: "Program",
	},
	{
		accessorKey: "lastName",
		header: "Last Name",
	},
	{
		accessorKey: "firstName",
		header: "First Name",
	},
	{
		accessorKey: "middleInitial",
		header: "M.I.",
		cell: ({ row }) => row.original.middleInitial || "—",
	},
	{
		accessorKey: "schoolYear",
		header: "School Year",
	},
];

/* =========================
	 RESET FILTERS
========================= */

function clearFilters() {
	search.value = "";
	activeFilter.value = "all";
}
</script>

<template>
	<div class="mx-auto w-full min-w-0 max-w-6xl space-y-4 px-2 py-3 sm:space-y-6 sm:px-6 sm:py-6">
		<!-- PAGE HEADER -->
		<div
			class="rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-100 sm:p-6 dark:bg-emerald-950/30 dark:ring-emerald-900"
		>
			<div class="flex items-start gap-3">
				<div
					class="flex size-11 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white"
				>
					<UIcon
						name="i-lucide-award"
						class="size-6"
					/>
				</div>

				<div class="min-w-0">
					<h1 class="text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
						Approved Scholars
					</h1>

					<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
						View officially approved scholarship applicants for TES and TDP.
					</p>
				</div>
			</div>
		</div>

		<!-- STATISTICS -->
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
			<!-- TOTAL SCHOLARS -->
			<UCard
				class="min-w-0 border-l-4 border-l-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30"
			>
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-emerald-700 dark:text-emerald-300">Total Approved</p>

					<UIcon
						name="i-lucide-graduation-cap"
						class="size-5 text-emerald-600"
					/>
				</div>

				<USkeleton
					v-if="isLoading"
					class="mt-2 h-9 w-16"
				/>

				<p
					v-else
					class="mt-1 text-3xl font-bold text-emerald-950 dark:text-emerald-100"
				>
					{{ isListAvailable ? totalScholars : "—" }}
				</p>
			</UCard>

			<!-- TES -->
			<UCard class="min-w-0 border-l-4 border-l-cyan-500 bg-cyan-50/80 dark:bg-cyan-950/30">
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-cyan-700 dark:text-cyan-300">TES Scholars</p>

					<UIcon
						name="i-lucide-book-open"
						class="size-5 text-cyan-600"
					/>
				</div>

				<USkeleton
					v-if="isLoading"
					class="mt-2 h-9 w-16"
				/>

				<p
					v-else
					class="mt-1 text-3xl font-bold text-cyan-950 dark:text-cyan-100"
				>
					{{ isListAvailable ? totalTES : "—" }}
				</p>
			</UCard>

			<!-- TDP -->
			<UCard class="min-w-0 border-l-4 border-l-violet-500 bg-violet-50/80 dark:bg-violet-950/30">
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-violet-700 dark:text-violet-300">TDP Scholars</p>

					<UIcon
						name="i-lucide-book-marked"
						class="size-5 text-violet-600"
					/>
				</div>

				<USkeleton
					v-if="isLoading"
					class="mt-2 h-9 w-16"
				/>

				<p
					v-else
					class="mt-1 text-3xl font-bold text-violet-950 dark:text-violet-100"
				>
					{{ isListAvailable ? totalTDP : "—" }}
				</p>
			</UCard>
		</div>

		<!-- IMPORTANT INFORMATION -->
		<UAlert
			color="info"
			variant="soft"
			icon="i-lucide-info"
			title="Scholarship Approval"
			description="Submitting an application does not guarantee scholarship approval. All applications are subject to review and final approval by authorized scholarship personnel."
		/>

		<!-- APPROVED SCHOLARS LIST -->
		<UCard
			class="min-w-0 border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
		>
			<div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="font-semibold text-slate-900 dark:text-white">Approved Scholars List</h2>

					<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
						{{
							isListAvailable
								? `${filteredScholars.length} approved records`
								: "Official scholarship results"
						}}
					</p>
				</div>

				<UInput
					v-if="isListAvailable"
					v-model="search"
					icon="i-lucide-search"
					placeholder="Search scholar..."
					class="w-full sm:w-64"
					:disabled="isLoading"
				/>
			</div>

			<!-- PROGRAM FILTERS -->
			<div
				v-if="isListAvailable"
				class="mb-4 flex flex-wrap gap-2"
			>
				<UButton
					v-for="filter in filters"
					:key="filter.value"
					:label="filter.label"
					:color="activeFilter === filter.value ? 'success' : 'neutral'"
					:variant="activeFilter === filter.value ? 'solid' : 'outline'"
					size="sm"
					:disabled="isLoading"
					@click="activeFilter = filter.value"
				/>
			</div>

			<!-- LOADING -->
			<div
				v-if="isLoading"
				class="flex flex-col items-center justify-center gap-3 py-12"
			>
				<UIcon
					name="i-lucide-loader-circle"
					class="size-8 animate-spin text-emerald-600"
				/>

				<p class="text-sm text-slate-500">Loading approved scholars...</p>
			</div>

			<!-- ERROR STATE -->
			<UAlert
				v-else-if="errorMessage"
				color="error"
				variant="soft"
				icon="i-lucide-circle-alert"
				title="Unable to Load Scholarship Results"
				:description="errorMessage"
			/>

			<!-- LIST NOT AVAILABLE -->
			<div
				v-else-if="!isListAvailable"
				class="flex flex-col items-center justify-center gap-4 px-2 py-10 text-center sm:py-14"
			>
				<div
					class="flex size-16 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/40"
				>
					<UIcon
						name="i-lucide-clipboard-list"
						class="size-8 text-emerald-600 dark:text-emerald-400"
					/>
				</div>

				<div class="max-w-md space-y-2">
					<h3 class="font-semibold text-slate-900 dark:text-white">
						Scholarship Results Unavailable
					</h3>

					<p class="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
						The approved scholars list is not currently available through the student portal. Please
						contact the scholarship office for official application results.
					</p>
				</div>

				<div class="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
					<UButton
						label="View Scholarship Programs"
						icon="i-lucide-graduation-cap"
						color="success"
						variant="solid"
						to="/user/scholarships"
						class="justify-center"
					/>

					<UButton
						label="View My Payouts"
						icon="i-lucide-wallet"
						color="neutral"
						variant="outline"
						to="/user/user-liquidation"
						class="justify-center"
					/>
				</div>
			</div>

			<!-- EMPTY STATE -->
			<div
				v-else-if="numberedScholars.length === 0"
				class="flex flex-col items-center justify-center gap-3 py-12 text-center"
			>
				<UIcon
					name="i-lucide-search-x"
					class="size-10 text-slate-400"
				/>

				<p class="font-medium text-slate-700 dark:text-slate-200">No Scholars Found</p>

				<p class="text-sm text-slate-500">
					{{
						search || activeFilter !== "all"
							? "No scholars match your search or selected program."
							: "No approved scholarship records are available."
					}}
				</p>

				<UButton
					v-if="search || activeFilter !== 'all'"
					label="Clear Filters"
					color="neutral"
					variant="outline"
					size="sm"
					@click="clearFilters"
				/>
			</div>

			<!-- MOBILE SCHOLAR CARDS -->
			<div
				v-else
				class="space-y-3"
			>
				<div class="space-y-3 md:hidden">
					<div
						v-for="scholar in numberedScholars"
						:key="scholar.no"
						class="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
					>
						<div class="flex items-start justify-between gap-3">
							<div class="min-w-0">
								<p class="break-words font-semibold text-slate-900 dark:text-white">
									{{ scholar.lastName }},
									{{ scholar.firstName }}
									{{ scholar.middleInitial ? `${scholar.middleInitial}.` : "" }}
								</p>

								<p class="mt-1 text-xs text-slate-500">
									School Year:
									{{ scholar.schoolYear }}
								</p>
							</div>

							<UBadge
								:color="
									scholar.scholarshipType === 'TES'
										? 'info'
										: scholar.scholarshipType === 'TDP'
											? 'secondary'
											: 'neutral'
								"
								variant="soft"
							>
								{{ scholar.scholarshipType }}
							</UBadge>
						</div>

						<div
							class="mt-3 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
						>
							<UIcon
								name="i-lucide-circle-check"
								class="size-4"
							/>

							Approved
						</div>
					</div>
				</div>

				<!-- DESKTOP TABLE -->
				<div
					class="hidden overflow-x-auto rounded-lg border border-slate-200 md:block dark:border-slate-800"
				>
					<UTable
						:data="numberedScholars"
						:columns="columns"
						class="min-w-[650px]"
					/>
				</div>
			</div>
		</UCard>

		<!-- FOOTER NOTICE -->
		<div
			class="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
		>
			<UIcon
				name="i-lucide-shield-check"
				class="mt-0.5 size-4 shrink-0 text-emerald-600"
			/>

			<p class="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
				Only officially approved and authorized scholarship information will be displayed. Personal
				application details remain protected.
			</p>
		</div>
	</div>
</template>
