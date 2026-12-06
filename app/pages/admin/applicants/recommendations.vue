<script setup lang="ts">
import { onMounted, ref } from "vue";

import { useScholarshipStore } from "~/stores/scholarship.store";
import { useScholarshipOfferingStore } from "~/stores/scholarship-offering.store";
import { useEligibilitySuggestionStore } from "~/stores/eligibility-suggestion.store";

import ApplicantRecommendations from "./components/ApplicantsRecommendations.vue";

definePageMeta({
	layout: "admin",
});

const scholarshipStore = useScholarshipStore();
const offeringStore = useScholarshipOfferingStore();
const eligibilityStore = useEligibilitySuggestionStore();

const isLoading = ref(true);
const loadError = ref<string | null>(null);

async function loadData() {
	if (eligibilityStore.isGenerating || eligibilityStore.isLoading) {
		return;
	}

	isLoading.value = true;
	loadError.value = null;

	try {
		const [programsLoaded, offeringsLoaded] = await Promise.all([
			scholarshipStore.fetchAll({
				page: 1,
				perPage: 100,
			}),

			offeringStore.getOfferings({
				page: 1,
				perPage: 100,
				sort: "createdAt",
				order: "desc",
			}),
		]);

		if (!offeringsLoaded) {
			loadError.value = offeringStore.errorMessage || "Unable to load scholarship offerings.";

			return;
		}

		if (!programsLoaded) {
			loadError.value = scholarshipStore.error || "Unable to load scholarship programs.";
		}
	} catch {
		loadError.value = "Unable to load recommendation information.";
	} finally {
		isLoading.value = false;
	}
}

onMounted(loadData);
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
						<h1 class="text-xl font-bold text-slate-900 dark:text-white">
							Applicant Recommendations
						</h1>

						<p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
							Generate and review TES and TDP eligibility recommendations using qualifying priority
							categories.
						</p>
					</div>
				</div>

				<UButton
					label="Refresh Offerings"
					icon="i-lucide-refresh-cw"
					color="neutral"
					variant="outline"
					:loading="isLoading"
					:disabled="isLoading || eligibilityStore.isGenerating || eligibilityStore.isLoading"
					@click="loadData"
				/>
			</div>
		</div>

		<!-- LOADING -->
		<div
			v-if="isLoading"
			class="flex items-center justify-center gap-3 py-12"
		>
			<UIcon
				name="i-lucide-loader-circle"
				class="size-6 animate-spin text-primary"
			/>

			<p class="text-sm text-slate-500">Loading scholarship offerings...</p>
		</div>

		<!-- ERROR -->
		<UAlert
			v-else-if="loadError"
			title="Unable to Load Recommendations"
			:description="loadError"
			color="error"
			variant="soft"
		/>

		<!-- RECOMMENDATIONS -->
		<ApplicantRecommendations
			v-else
			:offerings="offeringStore.offerings"
			:scholarship-programs="scholarshipStore.items"
		/>

		<p
			v-if="!isLoading && offeringStore.meta?.hasNext"
			class="text-xs text-amber-600"
		>
			Only the first 100 scholarship offerings are displayed.
		</p>

		<p class="text-xs text-slate-500">
			Eligibility recommendations are generated and saved by the backend. Final scholarship
			decisions remain with the administrator.
		</p>
	</div>
</template>
