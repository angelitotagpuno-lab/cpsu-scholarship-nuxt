import { defineStore } from "pinia";
import { computed, ref } from "vue";

import { eligibilitySuggestionService } from "~/services/eligibility-suggestion.service";

import type {
	EligibilityRunSummary,
	EligibilityRunDetail,
	EligibilitySuggestion,
} from "~/types/eligibility-suggestion";

import { parseApiError } from "~/utils/api-error";

export const useEligibilitySuggestionStore = defineStore("eligibility-suggestion", () => {
	/* =========================
				 STATE
			========================= */

	const offeringId = ref("");

	const runs = ref<EligibilityRunSummary[]>([]);

	const selectedRun = ref<EligibilityRunDetail | null>(null);

	const isLoading = ref(false);

	const isGenerating = ref(false);

	const hasLoadedRuns = ref(false);

	const error = ref<ReturnType<typeof parseApiError> | null>(null);

	let request = 0;

	/* =========================
				 COMPUTED
			========================= */

	const suggestions = computed<EligibilitySuggestion[]>(() => selectedRun.value?.suggestions ?? []);

	const hasExistingRun = computed(() => runs.value.length > 0 || selectedRun.value !== null);

	const totalSuggested = computed(() => selectedRun.value?.run.suggestedCount ?? 0);

	const threePriorityCount = computed(
		() => suggestions.value.filter((item) => item.priorityCount === 3).length,
	);

	const twoPriorityCount = computed(
		() => suggestions.value.filter((item) => item.priorityCount === 2).length,
	);

	const onePriorityCount = computed(
		() => suggestions.value.filter((item) => item.priorityCount === 1).length,
	);

	/* =========================
				 FETCH SAVED RUNS
			========================= */

	async function fetchRuns(id: string) {
		if (isGenerating.value) return false;

		const token = ++request;

		offeringId.value = id;
		runs.value = [];
		selectedRun.value = null;

		hasLoadedRuns.value = false;
		isLoading.value = true;
		error.value = null;

		try {
			const response = await eligibilitySuggestionService.index(id);

			if (token !== request) {
				return false;
			}

			runs.value = [...response.data].sort(
				(a, b) => new Date(b.run.generatedAt).getTime() - new Date(a.run.generatedAt).getTime(),
			);

			hasLoadedRuns.value = true;

			// Load the latest saved run automatically.
			const latest = runs.value[0];

			if (latest) {
				const detail = await eligibilitySuggestionService.show(id, latest.run.id);

				if (token !== request) {
					return false;
				}

				selectedRun.value = detail;
			}

			return true;
		} catch (e) {
			if (token === request) {
				error.value = parseApiError(e, "Unable to load eligibility suggestions.");
			}

			return false;
		} finally {
			if (token === request) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
				 FETCH SPECIFIC RUN
			========================= */

	async function fetchRun(id: string, runId: string) {
		if (isGenerating.value) return false;

		if (offeringId.value !== id) {
			return false;
		}

		const token = ++request;

		isLoading.value = true;
		error.value = null;
		selectedRun.value = null;

		try {
			const response = await eligibilitySuggestionService.show(id, runId);

			if (token !== request) {
				return false;
			}

			selectedRun.value = response;

			return true;
		} catch (e) {
			if (token === request) {
				error.value = parseApiError(e, "Unable to load the selected recommendation run.");
			}

			return false;
		} finally {
			if (token === request) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
				 GENERATE SUGGESTIONS
			========================= */

	async function generateSuggestions(id: string) {
		if (
			isGenerating.value ||
			isLoading.value ||
			!hasLoadedRuns.value ||
			hasExistingRun.value ||
			offeringId.value !== id
		) {
			return null;
		}

		isGenerating.value = true;
		error.value = null;

		try {
			const result = await eligibilitySuggestionService.generate(id);

			if (offeringId.value !== id) {
				return result;
			}

			selectedRun.value = result;

			runs.value = [
				{
					run: result.run,
					generatedByUser: result.generatedByUser,
				},
			];

			hasLoadedRuns.value = true;

			return result;
		} catch (e) {
			const failure = parseApiError(e, "Unable to generate eligibility suggestions.");

			// A run may already exist.
			// Refresh saved runs instead of retrying generation.
			if (failure.status === 409 && offeringId.value === id) {
				isGenerating.value = false;

				await fetchRuns(id);
			}

			if (offeringId.value === id) {
				error.value = failure;
			}

			return null;
		} finally {
			isGenerating.value = false;
		}
	}

	/* =========================
				 RESET STORE
			========================= */

	function reset() {
		if (isGenerating.value) return;

		request++;

		offeringId.value = "";
		runs.value = [];
		selectedRun.value = null;

		isLoading.value = false;
		hasLoadedRuns.value = false;
		error.value = null;
	}

	return {
		// State
		offeringId,
		runs,
		selectedRun,
		isLoading,
		isGenerating,
		hasLoadedRuns,
		error,

		// Computed
		suggestions,
		hasExistingRun,
		totalSuggested,
		threePriorityCount,
		twoPriorityCount,
		onePriorityCount,

		// Actions
		fetchRuns,
		fetchRun,
		generateSuggestions,
		reset,
	};
});
