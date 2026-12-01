<script setup lang="ts">
import { ref, computed, onMounted } from "vue";

import ScholarsTable from "./components/scholars-table.vue";
import PageHeader from "./components/page-header.vue";

import { applicationService } from "~/services/application.service";
import { applicationFormService } from "~/services/application-form.service";
import { scholarshipOfferingService } from "~/services/scholarship-offering.service";
import { scholarshipService } from "~/services/scholarship.service";
import { parseApiError } from "~/utils/api-error";

import type { Application } from "~/types/application";
import type { Scholar } from "~/types/scholar";
import type { ScholarshipOffering } from "~/types/scholarship-offering";
import type { ScholarshipProgram } from "~/types/scholarship";
import type { FormVersion } from "~/types/application-form";

definePageMeta({
	layout: "admin",
});

const toast = useToast();

type ScholarshipType = Scholar["scholarshipType"];
type ProgramFilter = "all" | "TES" | "TDP" | "Unknown";

const search = ref("");
const activeFilter = ref<ProgramFilter>("all");

const applications = ref<Application[]>([]);
const offerings = ref<ScholarshipOffering[]>([]);
const programs = ref<ScholarshipProgram[]>([]);

const formVersions = ref<Partial<Record<string, FormVersion>>>({});

const isLoading = ref(false);
const errorMessage = ref<string | null>(null);
const metadataWarning = ref<string | null>(null);

const STORAGE_KEY = "cpsu_scholar_edits_v1";
const REMOVED_KEY = "cpsu_removed_scholars_v1";

const scholarEdits = ref<Record<string, Partial<Scholar>>>({});
const removedScholarIds = ref<string[]>([]);

/* =========================
	 APPROVED APPLICATIONS
========================= */

function isApproved(app: Application): boolean {
	return ["accepted", "approved"].includes(app.status?.toLowerCase() ?? "");
}

const approvedApplications = computed(() => applications.value.filter(isApproved));

/* =========================
	 PROGRAM TYPE DETECTION
========================= */

function detectProgramType(name: unknown): ScholarshipType {
	if (typeof name !== "string") return "Unknown";

	const normalized = name.trim().toUpperCase();

	if (/\bTES\b/.test(normalized) || normalized.includes("TERTIARY EDUCATION SUBSIDY")) {
		return "TES";
	}

	if (/\bTDP\b/.test(normalized) || normalized.includes("TULONG DUNONG")) {
		return "TDP";
	}

	return "Unknown";
}

const programTypeById = computed<Partial<Record<string, ScholarshipType>>>(() => {
	const result: Partial<Record<string, ScholarshipType>> = {};

	for (const program of programs.value) {
		result[program.id] = detectProgramType(program.name);
	}

	return result;
});

const offeringById = computed(() => {
	return new Map(offerings.value.map((offering) => [offering.id, offering]));
});

function getScholarshipType(app: Application): ScholarshipType {
	// 1. Use the original published application form.
	if (app.formVersionId) {
		const form = formVersions.value[app.formVersionId];

		if (form?.programType === "tes") {
			return "TES";
		}

		if (form?.programType === "tdp") {
			return "TDP";
		}
	}

	// 2. Use the program included in the application.
	const directType = detectProgramType(app.offering?.scholarshipProgram?.name);

	if (directType !== "Unknown") {
		return directType;
	}

	// 3. Resolve the program through its offering.
	const offeringId = app.offering?.id ?? app.offeringId;

	const offering = offeringId ? offeringById.value.get(offeringId) : undefined;

	const programId = app.offering?.scholarshipProgramId ?? offering?.scholarshipProgramId;

	if (!programId) return "Unknown";

	// 4. Historical application fallback.
	return programTypeById.value[programId] ?? "Unknown";
}

/* =========================
	 CONVERT APPLICATION
========================= */

function getMiddleInitial(middleName?: string | null): string {
	const name = middleName?.trim() ?? "";

	if (!name || ["N/A", "NA", "NONE", "-"].includes(name.toUpperCase())) {
		return "";
	}

	return name.charAt(0).toUpperCase();
}

function toScholar(app: Application): Scholar {
	return {
		id: app.id,
		no: 0,
		scholarshipType: getScholarshipType(app),
		lastName: app.lastName || "",
		firstName: app.firstName || "",
		middleInitial: getMiddleInitial(app.middleName),
		course: app.course?.abbreviation || app.course?.name || "N/A",
		yearLevel: String(app.yearLevel ?? "N/A"),

		// These fields are not supplied by the application API.
		semester: "Not Set",
		enrolled: "Not Set",
	};
}

/* =========================
	 LOCAL CHANGES
========================= */

function loadLocalChanges() {
	if (!import.meta.client) return;

	scholarEdits.value = {};
	removedScholarIds.value = [];

	try {
		const savedEdits = localStorage.getItem(STORAGE_KEY);
		const savedRemoved = localStorage.getItem(REMOVED_KEY);

		if (savedEdits) {
			const parsed: unknown = JSON.parse(savedEdits);

			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				scholarEdits.value = parsed as Record<string, Partial<Scholar>>;
			}
		}

		if (savedRemoved) {
			const parsed: unknown = JSON.parse(savedRemoved);

			if (Array.isArray(parsed)) {
				removedScholarIds.value = parsed.filter((id): id is string => typeof id === "string");
			}
		}
	} catch (error) {
		console.error("Unable to load saved scholar changes:", error);
	}
}

function saveLocalChanges(): boolean {
	if (!import.meta.client) return false;

	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(scholarEdits.value));

		localStorage.setItem(REMOVED_KEY, JSON.stringify(removedScholarIds.value));

		return true;
	} catch (error) {
		console.error("Unable to save scholar changes:", error);

		toast.add({
			title: "Unable to Save Local Changes",
			description: "Your browser could not save the changes permanently.",
			color: "error",
			icon: "i-lucide-circle-alert",
		});

		return false;
	}
}

/* =========================
	 FETCH ALL API PAGES
========================= */

async function fetchAllPages<T>(
	fetchPage: (page: number) => Promise<{
		data: T[];
		meta: { hasNext: boolean };
	}>,
): Promise<T[]> {
	const results: T[] = [];

	let page = 1;
	let hasNext = true;

	while (hasNext) {
		const response = await fetchPage(page);

		if (!Array.isArray(response.data)) {
			throw new Error("Invalid API response.");
		}

		if (typeof response.meta?.hasNext !== "boolean") {
			throw new Error("Invalid pagination metadata.");
		}

		results.push(...response.data);

		hasNext = response.meta.hasNext;

		if (hasNext && response.data.length === 0) {
			throw new Error("Invalid pagination response.");
		}

		page++;
	}

	return results;
}

/* =========================
	 FETCH FORM VERSIONS
========================= */

async function loadFormVersions(items: Application[]): Promise<number> {
	const versionIds = [
		...new Set(
			items
				.map((app) => app.formVersionId)
				.filter((id): id is string => typeof id === "string" && id.length > 0),
		),
	];

	const loadedVersions: Partial<Record<string, FormVersion>> = {};

	let failedCount = 0;

	// Limit simultaneous requests.
	const batchSize = 5;

	for (let index = 0; index < versionIds.length; index += batchSize) {
		const batch = versionIds.slice(index, index + batchSize);

		const responses = await Promise.allSettled(batch.map((id) => applicationFormService.show(id)));

		responses.forEach((response, responseIndex) => {
			const id = batch[responseIndex];

			if (!id) return;

			if (response.status === "fulfilled") {
				loadedVersions[id] = response.value;
			} else {
				failedCount++;

				console.error("Unable to load application form:", id, response.reason);
			}
		});
	}

	formVersions.value = loadedVersions;

	return failedCount;
}

/* =========================
	 FETCH SCHOLARS
========================= */

async function fetchScholars() {
	if (isLoading.value) return;

	isLoading.value = true;
	errorMessage.value = null;
	metadataWarning.value = null;

	applications.value = [];
	offerings.value = [];
	programs.value = [];
	formVersions.value = {};

	try {
		const allApplications = await fetchAllPages((page) =>
			applicationService.index({
				page,
				perPage: 100,
				sort: "createdAt",
				order: "desc",
			}),
		);

		// Keep one record per application ID.
		applications.value = [...new Map(allApplications.map((app) => [app.id, app])).values()];

		const [offeringResult, programResult, formResult] = await Promise.allSettled([
			fetchAllPages((page) =>
				scholarshipOfferingService.index({
					page,
					perPage: 100,
					sort: "createdAt",
					order: "desc",
				}),
			),

			fetchAllPages((page) =>
				scholarshipService.index({
					page,
					perPage: 100,
					sort: "createdAt",
					order: "desc",
				}),
			),

			loadFormVersions(approvedApplications.value),
		]);

		if (offeringResult.status === "fulfilled") {
			offerings.value = offeringResult.value;
		} else {
			console.error("Unable to load scholarship offerings:", offeringResult.reason);
		}

		if (programResult.status === "fulfilled") {
			programs.value = programResult.value;
		} else {
			console.error("Unable to load scholarship programs:", programResult.reason);
		}

		const hasMetadataFailure =
			offeringResult.status === "rejected" ||
			programResult.status === "rejected" ||
			formResult.status === "rejected" ||
			(formResult.status === "fulfilled" && formResult.value > 0);

		if (hasMetadataFailure) {
			metadataWarning.value =
				"Some scholarship details could not be loaded. Available approved applications are still displayed.";
		}
	} catch (error) {
		applications.value = [];

		errorMessage.value = parseApiError(error, "Unable to load scholars.").message;

		toast.add({
			title: "Unable to Load Scholars",
			description: errorMessage.value,
			color: "error",
			icon: "i-lucide-circle-alert",
		});
	} finally {
		isLoading.value = false;
	}
}

/* =========================
	 SCHOLAR RECORDS
========================= */

const approvedScholars = computed<Scholar[]>(() => approvedApplications.value.map(toScholar));

const displayedScholars = computed<Scholar[]>(() =>
	approvedScholars.value
		.filter((scholar) => !removedScholarIds.value.includes(scholar.id))
		.map((scholar) => ({
			...scholar,
			...scholarEdits.value[scholar.id],

			// Preserve the original application identity.
			id: scholar.id,
			scholarshipType: scholar.scholarshipType,
		})),
);

/* =========================
	 STATISTICS
========================= */

// Count approved application records, including locally hidden ones.
const totalScholars = computed(() => approvedScholars.value.length);

const totalTES = computed(
	() => approvedScholars.value.filter((scholar) => scholar.scholarshipType === "TES").length,
);

const totalTDP = computed(
	() => approvedScholars.value.filter((scholar) => scholar.scholarshipType === "TDP").length,
);

const totalUnknown = computed(
	() => approvedScholars.value.filter((scholar) => scholar.scholarshipType === "Unknown").length,
);

const totalEnrolled = computed(
	() => displayedScholars.value.filter((scholar) => scholar.enrolled === "Enrolled").length,
);

const totalNotActive = computed(
	() =>
		displayedScholars.value.filter((scholar) =>
			["Not Enrolled", "Drop", "Stop"].includes(scholar.enrolled),
		).length,
);

const hiddenCount = computed(
	() =>
		approvedScholars.value.filter((scholar) => removedScholarIds.value.includes(scholar.id)).length,
);

const tabs = computed<
	{
		label: string;
		value: ProgramFilter;
		count: number;
	}[]
>(() => [
	{
		label: "All Scholars",
		value: "all",
		count: displayedScholars.value.length,
	},
	{
		label: "TES",
		value: "TES",
		count: displayedScholars.value.filter((scholar) => scholar.scholarshipType === "TES").length,
	},
	{
		label: "TDP",
		value: "TDP",
		count: displayedScholars.value.filter((scholar) => scholar.scholarshipType === "TDP").length,
	},
	{
		label: "Unknown",
		value: "Unknown",
		count: displayedScholars.value.filter((scholar) => scholar.scholarshipType === "Unknown")
			.length,
	},
]);

/* =========================
	 SEARCH AND FILTER
========================= */

const filteredScholars = computed(() => {
	const query = search.value.trim().toLowerCase();

	return displayedScholars.value.filter((scholar) => {
		const matchesProgram =
			activeFilter.value === "all" || scholar.scholarshipType === activeFilter.value;

		const matchesSearch =
			!query ||
			[
				scholar.scholarshipType,
				scholar.lastName,
				scholar.firstName,
				scholar.middleInitial,
				scholar.course,
				scholar.yearLevel,
				scholar.semester,
				scholar.enrolled,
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
	 UPDATE SCHOLAR LOCALLY
========================= */

function updateScholar(updatedScholar: Scholar) {
	const id = updatedScholar.id;

	if (!id || !approvedScholars.value.some((scholar) => scholar.id === id)) {
		return;
	}

	scholarEdits.value = {
		...scholarEdits.value,
		[id]: {
			lastName: updatedScholar.lastName,
			firstName: updatedScholar.firstName,
			middleInitial: updatedScholar.middleInitial,
			course: updatedScholar.course,
			yearLevel: updatedScholar.yearLevel,
			semester: updatedScholar.semester,
			enrolled: updatedScholar.enrolled,
		},
	};

	if (!saveLocalChanges()) return;

	toast.add({
		title: "Local Scholar Details Updated",
		description: "Changes were saved in this browser only. Backend records remain unchanged.",
		color: "success",
		icon: "i-lucide-check-circle",
	});
}

/* =========================
	 HIDE SCHOLAR LOCALLY
========================= */

function removeScholar(scholar: Scholar) {
	const id = scholar.id;

	if (!id) return;

	if (!removedScholarIds.value.includes(id)) {
		removedScholarIds.value = [...removedScholarIds.value, id];
	}

	if (!saveLocalChanges()) return;

	toast.add({
		title: "Scholar Hidden From List",
		description:
			`${scholar.firstName} ${scholar.lastName} ` + "has been hidden in this browser only.",
		color: "success",
		icon: "i-lucide-check-circle",
	});
}

/* =========================
	 RESTORE HIDDEN SCHOLARS
========================= */

function restoreHiddenScholars() {
	removedScholarIds.value = [];

	if (!saveLocalChanges()) return;

	toast.add({
		title: "Hidden Scholars Restored",
		description: "All approved scholars are visible again.",
		color: "success",
		icon: "i-lucide-check-circle",
	});
}

/* =========================
	 RESET LOCAL EDITS
========================= */

function resetLocalEdits() {
	if (
		!window.confirm(
			"Reset all locally edited scholar details? Original backend information will be restored.",
		)
	) {
		return;
	}

	scholarEdits.value = {};

	if (!saveLocalChanges()) return;

	toast.add({
		title: "Local Edits Reset",
		description: "Original backend application information has been restored.",
		color: "success",
		icon: "i-lucide-check-circle",
	});
}

onMounted(async () => {
	loadLocalChanges();
	await fetchScholars();
});
</script>

<template>
	<div class="h-full min-w-0 space-y-6 overflow-y-auto bg-slate-50 p-3 sm:p-6 dark:bg-slate-950">
		<!-- PAGE HEADER -->
		<div
			class="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 dark:bg-slate-900 dark:ring-slate-800"
		>
			<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex min-w-0 items-center gap-3">
					<UDashboardSidebarCollapse />

					<PageHeader
						title="Scholars"
						description="View accepted and approved TES and TDP scholarship applicants."
					/>
				</div>

				<UButton
					label="Refresh"
					icon="i-lucide-refresh-cw"
					color="neutral"
					variant="outline"
					class="justify-center"
					:loading="isLoading"
					:disabled="isLoading"
					@click="fetchScholars"
				/>
			</div>
		</div>

		<!-- STATISTICS -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
			<!-- TOTAL -->
			<UCard class="border-l-4 border-l-blue-500 bg-blue-50/80 dark:bg-blue-950/30">
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-blue-700 dark:text-blue-300">Total Scholars</p>

					<UIcon
						name="i-lucide-graduation-cap"
						class="size-5 text-blue-600"
					/>
				</div>

				<USkeleton
					v-if="isLoading"
					class="mt-2 h-9 w-16"
				/>

				<p
					v-else
					class="mt-1 text-3xl font-bold text-blue-950 dark:text-blue-100"
				>
					{{ errorMessage ? "—" : totalScholars }}
				</p>

				<p class="mt-1 text-xs text-blue-600 dark:text-blue-400">Approved application records</p>
			</UCard>

			<!-- TES -->
			<UCard class="border-l-4 border-l-cyan-500 bg-cyan-50/80 dark:bg-cyan-950/30">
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
					{{ errorMessage ? "—" : totalTES }}
				</p>

				<p class="mt-1 text-xs text-cyan-600 dark:text-cyan-400">Tertiary Education Subsidy</p>
			</UCard>

			<!-- TDP -->
			<UCard class="border-l-4 border-l-violet-500 bg-violet-50/80 dark:bg-violet-950/30">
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
					{{ errorMessage ? "—" : totalTDP }}
				</p>

				<p class="mt-1 text-xs text-violet-600 dark:text-violet-400">Tulong Dunong Program</p>
			</UCard>

			<!-- ENROLLED -->
			<UCard class="border-l-4 border-l-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30">
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-emerald-700 dark:text-emerald-300">Enrolled</p>

					<UIcon
						name="i-lucide-user-check"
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
					{{ errorMessage ? "—" : totalEnrolled }}
				</p>

				<p class="mt-1 text-xs text-emerald-600 dark:text-emerald-400">Local enrollment records</p>
			</UCard>

			<!-- NOT ACTIVE -->
			<UCard class="border-l-4 border-l-rose-500 bg-rose-50/80 dark:bg-rose-950/30">
				<div class="flex items-center justify-between">
					<p class="text-sm font-medium text-rose-700 dark:text-rose-300">Not Active</p>

					<UIcon
						name="i-lucide-user-minus"
						class="size-5 text-rose-600"
					/>
				</div>

				<USkeleton
					v-if="isLoading"
					class="mt-2 h-9 w-16"
				/>

				<p
					v-else
					class="mt-1 text-3xl font-bold text-rose-950 dark:text-rose-100"
				>
					{{ errorMessage ? "—" : totalNotActive }}
				</p>

				<p class="mt-1 text-xs text-rose-600 dark:text-rose-400">Local enrollment records</p>
			</UCard>
		</div>

		<!-- LOCAL DATA NOTICE -->
		<UAlert
			color="info"
			variant="soft"
			icon="i-lucide-info"
			title="Scholar Record Management"
			description="Approved applications are retrieved from the backend. Updates to scholar details, semester, enrollment status, and removed records are currently stored in this browser only."
		/>

		<!-- ERROR -->
		<UAlert
			v-if="errorMessage"
			color="error"
			variant="soft"
			icon="i-lucide-circle-alert"
			title="Unable to Load Scholars"
			:description="errorMessage"
		/>

		<!-- METADATA WARNING -->
		<UAlert
			v-if="metadataWarning && !isLoading"
			color="warning"
			variant="soft"
			icon="i-lucide-info"
			title="Some Scholarship Details Are Unavailable"
			:description="metadataWarning"
		/>

		<!-- UNKNOWN PROGRAM WARNING -->
		<UAlert
			v-if="totalUnknown > 0 && !isLoading"
			color="warning"
			variant="soft"
			icon="i-lucide-circle-help"
			title="Unclassified Scholarship Records"
			:description="`${totalUnknown} approved application record(s) could not be classified as TES or TDP. These records remain available under the Unknown filter.`"
		/>

		<!-- PROGRAM FILTERS -->
		<div class="flex flex-wrap gap-2">
			<UButton
				v-for="tab in tabs"
				:key="tab.value"
				:color="activeFilter === tab.value ? 'success' : 'neutral'"
				:variant="activeFilter === tab.value ? 'solid' : 'outline'"
				:disabled="isLoading"
				@click="activeFilter = tab.value"
			>
				{{ tab.label }}

				<span class="rounded-md bg-black/5 px-1.5 py-0.5 text-xs dark:bg-white/10">
					{{ tab.count }}
				</span>
			</UButton>
		</div>

		<!-- SCHOLAR LIST -->
		<UCard
			class="min-w-0 bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
		>
			<!-- TABLE HEADER -->
			<div class="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h2 class="font-semibold text-slate-900 dark:text-white">
						{{ activeFilter === "all" ? "Scholar List" : `${activeFilter} Scholars` }}
					</h2>

					<p class="text-sm text-slate-500 dark:text-slate-400">
						Accepted and approved scholarship applicants.
					</p>
				</div>

				<div class="flex flex-col gap-2 sm:w-80">
					<UInput
						v-model="search"
						icon="i-lucide-search"
						placeholder="Search scholar, program, course..."
						color="neutral"
						variant="outline"
						class="w-full"
					/>

					<span class="text-right text-xs font-medium text-slate-500 dark:text-slate-400">
						{{ filteredScholars.length }} records
					</span>
				</div>
			</div>

			<!-- LOCAL RECORD ACTIONS -->
			<div
				v-if="hiddenCount > 0 || Object.keys(scholarEdits).length > 0"
				class="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50"
			>
				<UButton
					v-if="hiddenCount > 0"
					:label="`Restore Hidden (${hiddenCount})`"
					icon="i-lucide-eye"
					color="neutral"
					variant="outline"
					size="sm"
					:disabled="isLoading"
					@click="restoreHiddenScholars"
				/>

				<UButton
					v-if="Object.keys(scholarEdits).length > 0"
					label="Reset Local Edits"
					icon="i-lucide-rotate-ccw"
					color="neutral"
					variant="outline"
					size="sm"
					:disabled="isLoading"
					@click="resetLocalEdits"
				/>

				<p class="text-xs text-slate-500">These actions affect this browser only.</p>
			</div>

			<!-- LOADING -->
			<div
				v-if="isLoading"
				class="flex flex-col items-center justify-center gap-3 py-12"
			>
				<UIcon
					name="i-lucide-loader-circle"
					class="size-8 animate-spin text-primary"
				/>

				<p class="text-sm text-slate-500">Loading approved scholars...</p>
			</div>

			<!-- FAILED REQUEST -->
			<div
				v-else-if="errorMessage"
				class="flex flex-col items-center justify-center gap-3 py-12"
			>
				<UIcon
					name="i-lucide-cloud-off"
					class="size-10 text-slate-400"
				/>

				<p class="text-sm text-slate-500">Scholar records are currently unavailable.</p>

				<UButton
					label="Try Again"
					icon="i-lucide-refresh-cw"
					color="neutral"
					variant="outline"
					@click="fetchScholars"
				/>
			</div>

			<!-- EMPTY STATE -->
			<div
				v-else-if="numberedScholars.length === 0"
				class="flex flex-col items-center justify-center gap-3 py-12"
			>
				<UIcon
					name="i-lucide-graduation-cap"
					class="size-10 text-slate-400"
				/>

				<p class="font-medium text-slate-700 dark:text-slate-200">No scholars found</p>

				<p class="text-center text-sm text-slate-500">
					{{
						search || activeFilter !== "all"
							? "No scholars match your selected filters."
							: "Accepted and approved applicants will appear here."
					}}
				</p>

				<UButton
					v-if="search || activeFilter !== 'all'"
					label="Clear Filters"
					color="neutral"
					variant="outline"
					size="sm"
					@click="
						search = '';
						activeFilter = 'all';
					"
				/>
			</div>

			<!-- SCHOLARS TABLE -->
			<div
				v-else
				class="min-w-0 overflow-x-auto"
			>
				<ScholarsTable
					:scholars="numberedScholars"
					:on-remove="removeScholar"
					:on-update="updateScholar"
				/>
			</div>
		</UCard>
	</div>
</template>
