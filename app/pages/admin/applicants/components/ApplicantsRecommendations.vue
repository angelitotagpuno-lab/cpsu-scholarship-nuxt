<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useEligibilitySuggestionStore } from "~/stores/eligibility-suggestion.store";

import type { Application } from "~/types/application";
import type { ScholarshipProgram } from "~/types/scholarship";
import type { ScholarshipOffering } from "~/types/scholarship-offering";

const props = defineProps<{
	offerings: ScholarshipOffering[];
	scholarshipPrograms: ScholarshipProgram[];
}>();

const store = useEligibilitySuggestionStore();
const toast = useToast();

type ProgramFilter = "all" | "tes" | "tdp";

const program = ref<ProgramFilter>("all");
const selectedOfferingId = ref("");
const showGenerateModal = ref(false);

const isBusy = computed(() => store.isLoading || store.isGenerating);

/* =========================
	 SCHOLARSHIP PROGRAMS
========================= */

function getProgramName(offering: ScholarshipOffering): string {
	const matched = props.scholarshipPrograms.find(
		(item) => item.id === offering.scholarshipProgramId,
	);

	return matched?.name ?? "Scholarship Offering";
}

function getProgramType(offering: ScholarshipOffering): "tes" | "tdp" | "unknown" {
	const name = getProgramName(offering).trim().toLowerCase();

	if (name === "tes" || name.includes("tertiary education subsidy")) {
		return "tes";
	}

	if (name === "tdp" || name.includes("tulong dunong")) {
		return "tdp";
	}

	return "unknown";
}

const tesCount = computed(
	() => props.offerings.filter((item) => getProgramType(item) === "tes").length,
);

const tdpCount = computed(
	() => props.offerings.filter((item) => getProgramType(item) === "tdp").length,
);

const filteredOfferings = computed(() => {
	if (program.value === "all") {
		return props.offerings;
	}

	return props.offerings.filter((item) => getProgramType(item) === program.value);
});

const offeringOptions = computed(() =>
	filteredOfferings.value.map((offering) => ({
		label: `${getProgramName(offering)} — SY ${offering.schoolYear} — ${
			offering.isArchived ? "Archived" : offering.isActive ? "Active" : "Inactive"
		} — ${offering.id.slice(0, 8)}`,
		value: offering.id,
	})),
);

const selectedOffering = computed(
	() => props.offerings.find((item) => item.id === selectedOfferingId.value) ?? null,
);

const canGenerate = computed(() => {
	const offering = selectedOffering.value;

	return (
		!!offering &&
		!offering.isActive &&
		!offering.isArchived &&
		store.offeringId === offering.id &&
		store.hasLoadedRuns &&
		!store.hasExistingRun &&
		!store.isLoading &&
		!store.isGenerating
	);
});

/* =========================
	 OFFERING SELECTION
========================= */

function changeProgram(value: ProgramFilter) {
	if (isBusy.value) return;

	program.value = value;

	if (!filteredOfferings.value.some((item) => item.id === selectedOfferingId.value)) {
		selectedOfferingId.value = "";
	}
}

watch(
	selectedOfferingId,
	async (id) => {
		showGenerateModal.value = false;

		if (!id) {
			store.reset();
			return;
		}

		await store.fetchRuns(id);
	},
	{ immediate: true },
);

watch(filteredOfferings, (items) => {
	if (
		!isBusy.value &&
		selectedOfferingId.value &&
		!items.some((item) => item.id === selectedOfferingId.value)
	) {
		selectedOfferingId.value = "";
	}
});

/* =========================
	 SAVED RECOMMENDATION RUNS
========================= */

const runOptions = computed(() =>
	store.runs.map((item) => ({
		label: `${formatDate(item.run.generatedAt)} — ${item.run.suggestedCount} suggested`,
		value: item.run.id,
	})),
);

const selectedRunId = computed(() => store.selectedRun?.run.id ?? "");

async function selectRun(id: string) {
	if (!selectedOfferingId.value || !id) return;

	await store.fetchRun(selectedOfferingId.value, id);
}

async function refreshRuns() {
	if (!selectedOfferingId.value || isBusy.value) return;

	await store.fetchRuns(selectedOfferingId.value);
}

/* =========================
	 GENERATE RECOMMENDATIONS
========================= */

function openGenerateConfirmation() {
	if (!canGenerate.value) return;

	showGenerateModal.value = true;
}

async function generateRecommendations() {
	if (!canGenerate.value || !selectedOffering.value) {
		return;
	}

	const id = selectedOffering.value.id;

	const result = await store.generateSuggestions(id);

	showGenerateModal.value = false;

	if (!result) {
		toast.add({
			title: "Unable to generate recommendations",
			description: store.error?.message ?? "Please refresh the saved runs and try again.",
			color: "error",
		});

		return;
	}

	toast.add({
		title: "Recommendations generated",
		description: `${result.run.suggestedCount} applicant(s) suggested for manual review.`,
		color: "success",
	});
}

/* =========================
	 DISPLAY HELPERS
========================= */

const rankedSuggestions = computed(() => [...store.suggestions].sort((a, b) => a.rank - b.rank));

const isHistoricalRun = computed(() => {
	const criteria = store.selectedRun?.run.criteriaSnapshot;

	return (
		!!criteria &&
		(criteria.maxGwa !== undefined || criteria.maxAnnualFamilyIncomeExclusive !== undefined)
	);
});

function fullName(app: Application): string {
	return [app.firstName, app.middleName, app.lastName, app.extName].filter(Boolean).join(" ");
}

function formatDate(value: string): string {
	const date = new Date(value);

	if (Number.isNaN(date.getTime())) return "N/A";

	return new Intl.DateTimeFormat("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(date);
}

function getProofLabel(proof: string): string {
	switch (proof) {
		case "fourPs":
			return "4Ps";
		case "ip":
			return "IP";
		case "pwd":
			return "PWD";
		default:
			return proof;
	}
}

function getProofColor(proof: string) {
	switch (proof) {
		case "fourPs":
			return "info";
		case "ip":
			return "warning";
		case "pwd":
			return "success";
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
			return "warning";
		case "rejected":
			return "error";
		default:
			return "neutral";
	}
}

function formatCurrency(value: number | string | null): string {
	if (value === null || String(value).trim() === "") {
		return "N/A";
	}

	const amount = Number(value);

	if (!Number.isFinite(amount)) return "N/A";

	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(amount);
}

const generatedBy = computed(() => {
	const user = store.selectedRun?.generatedByUser;

	if (!user) return "Unavailable";

	return (
		user.name ||
		[user.firstName, user.lastName].filter(Boolean).join(" ") ||
		user.email ||
		"Unavailable"
	);
});
</script>

<template>
	<div class="min-w-0 space-y-5">
		<!-- PROGRAM FILTERS -->
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
			<UButton
				:variant="program === 'all' ? 'solid' : 'outline'"
				:color="program === 'all' ? 'primary' : 'neutral'"
				:disabled="isBusy"
				size="lg"
				block
				class="justify-between"
				@click="changeProgram('all')"
			>
				<span>All Offerings</span>
				<UBadge
					color="neutral"
					variant="soft"
				>
					{{ offerings.length }}
				</UBadge>
			</UButton>

			<UButton
				:variant="program === 'tes' ? 'solid' : 'outline'"
				:color="program === 'tes' ? 'primary' : 'neutral'"
				:disabled="isBusy"
				size="lg"
				block
				class="justify-between"
				@click="changeProgram('tes')"
			>
				<span>TES Offerings</span>
				<UBadge
					color="neutral"
					variant="soft"
				>
					{{ tesCount }}
				</UBadge>
			</UButton>

			<UButton
				:variant="program === 'tdp' ? 'solid' : 'outline'"
				:color="program === 'tdp' ? 'primary' : 'neutral'"
				:disabled="isBusy"
				size="lg"
				block
				class="justify-between"
				@click="changeProgram('tdp')"
			>
				<span>TDP Offerings</span>
				<UBadge
					color="neutral"
					variant="soft"
				>
					{{ tdpCount }}
				</UBadge>
			</UButton>
		</div>

		<!-- OFFERING SELECTION -->
		<UCard>
			<template #header>
				<h2 class="font-semibold">Scholarship Offering</h2>

				<p class="text-sm text-slate-500">
					Select an offering to view or generate recommendations.
				</p>
			</template>

			<div class="space-y-4">
				<UFormField label="Select Scholarship Offering">
					<USelect
						v-model="selectedOfferingId"
						:items="offeringOptions"
						:disabled="isBusy"
						placeholder="Choose an offering"
						class="w-full"
					/>
				</UFormField>

				<div
					v-if="selectedOffering"
					class="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3 dark:bg-slate-800"
				>
					<div>
						<p class="text-xs text-slate-500">Program</p>
						<p class="font-semibold">
							{{ getProgramName(selectedOffering) }}
						</p>
					</div>

					<div>
						<p class="text-xs text-slate-500">School Year</p>
						<p class="font-semibold">
							{{ selectedOffering.schoolYear }}
						</p>
					</div>

					<div>
						<p class="mb-1 text-xs text-slate-500">Offering Status</p>

						<UBadge
							:color="
								selectedOffering.isArchived
									? 'neutral'
									: selectedOffering.isActive
										? 'success'
										: 'warning'
							"
							variant="soft"
						>
							{{
								selectedOffering.isArchived
									? "Archived"
									: selectedOffering.isActive
										? "Active"
										: "Inactive"
							}}
						</UBadge>
					</div>
				</div>

				<UAlert
					v-if="selectedOffering?.isArchived"
					color="warning"
					variant="soft"
					title="Archived Offering"
					description="You can view saved recommendations, but generation is disabled."
				/>

				<UAlert
					v-else-if="selectedOffering?.isActive"
					color="warning"
					variant="soft"
					icon="i-lucide-lock"
					title="Application Period Is Still Open"
					description="Close the scholarship offering from Programs before generating eligibility suggestions."
				/>

				<UAlert
					v-if="store.hasExistingRun"
					color="info"
					variant="soft"
					icon="i-lucide-file-check"
					title="Recommendation Run Already Exists"
					description="Only one eligibility recommendation run is permitted per offering."
				/>

				<div class="flex flex-wrap gap-2">
					<UButton
						label="Generate Recommendations"
						icon="i-lucide-list-checks"
						color="primary"
						:disabled="!canGenerate"
						:loading="store.isGenerating"
						@click="openGenerateConfirmation"
					/>

					<UButton
						label="Refresh Runs"
						icon="i-lucide-refresh-cw"
						color="neutral"
						variant="outline"
						:disabled="!selectedOfferingId || isBusy"
						:loading="store.isLoading"
						@click="refreshRuns"
					/>

					<UButton
						label="Manage Offerings"
						icon="i-lucide-settings"
						color="neutral"
						variant="outline"
						to="/admin/scholarship"
					/>
				</div>
			</div>
		</UCard>

		<!-- ELIGIBILITY INFORMATION -->
		<UAlert
			color="info"
			variant="soft"
			icon="i-lucide-info"
			title="Manual Review Required"
			description="New recommendations prioritize applicants with qualifying 4Ps, IP, and PWD information. The administrator remains responsible for verification and final approval."
		/>

		<!-- ERROR -->
		<UAlert
			v-if="store.error"
			color="error"
			variant="soft"
			title="Recommendation Error"
			:description="store.error.message"
		/>

		<!-- LOADING -->
		<UCard v-if="isBusy">
			<div class="flex items-center justify-center gap-3 py-10">
				<UIcon
					name="i-lucide-loader-circle"
					class="size-6 animate-spin text-primary"
				/>

				<p class="text-sm text-slate-500">
					{{
						store.isGenerating
							? "Generating eligibility suggestions..."
							: "Loading recommendation runs..."
					}}
				</p>
			</div>
		</UCard>

		<!-- NO OFFERING SELECTED -->
		<UCard v-else-if="!selectedOffering">
			<div class="py-10 text-center">
				<UIcon
					name="i-lucide-list-filter"
					class="mb-3 size-10 text-slate-400"
				/>

				<h3 class="font-semibold">Select an Offering</h3>

				<p class="mt-2 text-sm text-slate-500">
					Choose a scholarship offering to view its recommendations.
				</p>
			</div>
		</UCard>

		<!-- NO SAVED RUN -->
		<UCard v-else-if="store.hasLoadedRuns && !store.hasExistingRun">
			<div class="py-10 text-center">
				<UIcon
					name="i-lucide-file-clock"
					class="mb-3 size-10 text-slate-400"
				/>

				<h3 class="font-semibold">No Recommendation Run Yet</h3>

				<p class="mt-2 text-sm text-slate-500">
					Generate recommendations after the application period closes.
				</p>
			</div>
		</UCard>

		<!-- SAVED RUN HISTORY -->
		<UCard v-if="store.runs.length && !isBusy">
			<template #header>
				<h2 class="font-semibold">Recommendation History</h2>
			</template>

			<UFormField label="Saved Recommendation Run">
				<USelect
					:model-value="selectedRunId"
					:items="runOptions"
					class="w-full"
					@update:model-value="selectRun"
				/>
			</UFormField>

			<div
				v-if="store.selectedRun"
				class="mt-4 grid gap-3 text-sm sm:grid-cols-2"
			>
				<div>
					<p class="text-slate-500">Generated At</p>
					<p class="font-medium">
						{{ formatDate(store.selectedRun.run.generatedAt) }}
					</p>
				</div>

				<div>
					<p class="text-slate-500">Generated By</p>
					<p class="font-medium">{{ generatedBy }}</p>
				</div>
			</div>
		</UCard>

		<template v-if="store.selectedRun && !isBusy">
			<UAlert
				v-if="isHistoricalRun"
				color="warning"
				variant="soft"
				title="Historical Recommendation Run"
				description="This saved run uses earlier eligibility criteria. Its original ranking and historical values are preserved."
			/>

			<!-- SUMMARY CARDS -->
			<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<UCard>
					<UIcon
						name="i-lucide-users"
						class="size-6 text-primary"
					/>
					<p class="mt-2 text-xs text-slate-500">Total Suggested</p>
					<p class="text-2xl font-bold">
						{{ store.totalSuggested }}
					</p>
				</UCard>

				<UCard v-if="!isHistoricalRun">
					<UIcon
						name="i-lucide-award"
						class="size-6 text-emerald-600"
					/>
					<p class="mt-2 text-xs text-slate-500">3 Priority Categories</p>
					<p class="text-2xl font-bold">
						{{ store.threePriorityCount }}
					</p>
				</UCard>

				<UCard v-if="!isHistoricalRun">
					<UIcon
						name="i-lucide-medal"
						class="size-6 text-blue-600"
					/>
					<p class="mt-2 text-xs text-slate-500">2 Priority Categories</p>
					<p class="text-2xl font-bold">
						{{ store.twoPriorityCount }}
					</p>
				</UCard>

				<UCard v-if="!isHistoricalRun">
					<UIcon
						name="i-lucide-circle-check"
						class="size-6 text-amber-600"
					/>
					<p class="mt-2 text-xs text-slate-500">1 Priority Category</p>
					<p class="text-2xl font-bold">
						{{ store.onePriorityCount }}
					</p>
				</UCard>
			</div>

			<!-- RECOMMENDATION TABLE -->
			<UCard>
				<template #header>
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h2 class="font-semibold">Ranked Applicant Recommendations</h2>

							<p class="text-sm text-slate-500">Ranking provided by the backend.</p>
						</div>

						<UBadge
							color="primary"
							variant="soft"
						>
							{{ store.totalSuggested }} suggested
						</UBadge>
					</div>
				</template>

				<div class="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
					<table class="w-full min-w-[850px] text-left text-sm">
						<thead class="bg-slate-50 dark:bg-slate-800">
							<tr>
								<th class="p-3">Rank</th>
								<th class="p-3">Applicant</th>
								<th class="p-3">Course</th>
								<th class="p-3">Priority Evidence</th>
								<th class="p-3">Priority Count</th>
								<th
									v-if="isHistoricalRun"
									class="p-3"
								>
									GWA
								</th>
								<th
									v-if="isHistoricalRun"
									class="p-3"
								>
									Annual Family Income
								</th>
								<th class="p-3">Status</th>
							</tr>
						</thead>

						<tbody>
							<tr
								v-for="entry in rankedSuggestions"
								:key="entry.application.id"
								class="border-t border-slate-200 dark:border-slate-800"
							>
								<td class="p-3">
									<UBadge
										color="neutral"
										variant="soft"
									>
										#{{ entry.rank }}
									</UBadge>
								</td>

								<td class="p-3 font-medium">
									{{ fullName(entry.application) }}
								</td>

								<td class="p-3">
									{{
										// eslint-disable-next-line vue/operator-linebreak
										entry.application.course?.abbreviation ||
										// eslint-disable-next-line vue/operator-linebreak
										entry.application.course?.name ||
										"N/A"
									}}
								</td>

								<td class="p-3">
									<div class="flex flex-wrap gap-1">
										<UBadge
											v-for="(proof, index) in entry.priorityProofs"
											:key="index"
											:color="getProofColor(proof)"
											variant="soft"
										>
											{{ getProofLabel(proof) }}
										</UBadge>

										<span
											v-if="!entry.priorityProofs.length"
											class="text-slate-500"
										>
											None recorded
										</span>
									</div>
								</td>

								<td class="p-3 font-semibold">
									{{ entry.priorityCount }}
								</td>

								<td
									v-if="isHistoricalRun"
									class="p-3"
								>
									{{ entry.gwa ?? "N/A" }}
								</td>

								<td
									v-if="isHistoricalRun"
									class="p-3"
								>
									{{ formatCurrency(entry.annualFamilyIncome) }}
								</td>

								<td class="p-3">
									<UBadge
										:color="getStatusColor(entry.application.status)"
										variant="soft"
									>
										{{ entry.application.status.replaceAll("_", " ") }}
									</UBadge>
								</td>
							</tr>

							<tr v-if="!rankedSuggestions.length">
								<td
									:colspan="isHistoricalRun ? 8 : 6"
									class="p-8 text-center text-slate-500"
								>
									This saved run contains no suggested applicants.
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
					<p class="text-xs text-slate-500">
						Recommendations do not constitute scholarship approval.
					</p>

					<UButton
						label="Review Applicants"
						icon="i-lucide-arrow-right"
						color="primary"
						to="/admin/applicants"
					/>
				</div>
			</UCard>
		</template>

		<!-- GENERATION CONFIRMATION -->
		<UModal
			v-model:open="showGenerateModal"
			title="Generate Eligibility Recommendations"
			description="Confirm the generation of a saved recommendation run."
			:dismissible="!store.isGenerating"
		>
			<template #body>
				<div class="space-y-4">
					<UAlert
						color="warning"
						variant="soft"
						icon="i-lucide-alert-triangle"
						title="One-Time Generation"
						description="Only one recommendation run can be generated for this offering, even if no applicants qualify."
					/>

					<div class="space-y-2 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800">
						<p v-if="selectedOffering">
							<b>Program:</b>
							{{ getProgramName(selectedOffering) }}
						</p>

						<p>
							<b>School Year:</b>
							{{ selectedOffering?.schoolYear }}
						</p>
					</div>

					<p class="text-sm text-slate-600 dark:text-slate-300">
						The backend will evaluate pending applications using qualifying 4Ps, IP, and PWD
						information. Suggested applicants will be moved to Under Review.
					</p>

					<p class="text-sm font-medium">No applicants will be automatically approved.</p>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="store.isGenerating"
						@click="showGenerateModal = false"
					/>

					<UButton
						label="Confirm Generation"
						icon="i-lucide-check"
						color="primary"
						:loading="store.isGenerating"
						:disabled="!canGenerate"
						@click="generateRecommendations"
					/>
				</div>
			</template>
		</UModal>
	</div>
</template>
