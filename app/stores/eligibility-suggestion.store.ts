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

	const isRegenerating = ref(false);

	const hasLoadedRuns = ref(false);

	const error = ref<ReturnType<typeof parseApiError> | null>(null);

	let request = 0;

	/* =========================
		   COMPUTED
		========================= */

	const isBusy = computed(() => isLoading.value || isGenerating.value || isRegenerating.value);

	const suggestions = computed<EligibilitySuggestion[]>(() =>
		[...(selectedRun.value?.suggestions ?? [])].sort((a, b) => a.rank - b.rank),
	);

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

	const zeroPriorityCount = computed(
		() => suggestions.value.filter((item) => item.priorityCount === 0).length,
	);

	const isRecoverableRun = computed(
		() => selectedRun.value?.run.criteriaSnapshot.minimumPriorityCount === 1,
	);

	const isNewCriteria = computed(
		() => selectedRun.value?.run.criteriaSnapshot.minimumPriorityCount === 0,
	);

	/* =========================
		   SAVE RUN LOCALLY
		========================= */

	function saveRun(result: EligibilityRunDetail) {
		selectedRun.value = result;

		const summary: EligibilityRunSummary = {
			run: result.run,
			generatedByUser: result.generatedByUser,
		};

		runs.value = [summary, ...runs.value.filter((item) => item.run.id !== result.run.id)].sort(
			(a, b) => new Date(b.run.generatedAt).getTime() - new Date(a.run.generatedAt).getTime(),
		);

		hasLoadedRuns.value = true;
	}

	/* =========================
		   FETCH SAVED RUNS
		========================= */

	async function fetchRuns(id: string) {
		if (!id || isGenerating.value || isRegenerating.value) {
			return false;
		}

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

			const latest = runs.value[0];

			if (latest) {
				const detail = await eligibilitySuggestionService.show(id, latest.run.id);

				if (token !== request) {
					return false;
				}

				selectedRun.value = detail;
			}

			hasLoadedRuns.value = true;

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
		if (isGenerating.value || isRegenerating.value || offeringId.value !== id) {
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
		   RECONCILE FAILED WRITE
		========================= */

	async function reconcileFailedWrite(id: string, failure: ReturnType<typeof parseApiError>) {
		const status = failure.status;

		const shouldRefresh = status === 409 || status === 408 || !status || status >= 500;

		if (shouldRefresh && offeringId.value === id) {
			await fetchRuns(id);
		}

		if (offeringId.value === id) {
			error.value = failure;
		}
	}

	/* =========================
		   GENERATE SUGGESTIONS
		========================= */

	async function generateSuggestions(id: string) {
		if (isBusy.value || !hasLoadedRuns.value || hasExistingRun.value || offeringId.value !== id) {
			return null;
		}

		isGenerating.value = true;

		error.value = null;

		try {
			const result = await eligibilitySuggestionService.generate(id);

			if (offeringId.value === id) {
				saveRun(result);
			}

			return result;
		} catch (e) {
			const failure = parseApiError(e, "Unable to generate eligibility suggestions.");

			isGenerating.value = false;

			await reconcileFailedWrite(id, failure);

			return null;
		} finally {
			isGenerating.value = false;
		}
	}

	/* =========================
		   REGENERATE SUGGESTIONS
		========================= */

	async function regenerateSuggestions(id: string, runId: string) {
		if (
			isBusy.value ||
			!hasLoadedRuns.value ||
			offeringId.value !== id ||
			selectedRun.value?.run.id !== runId ||
			!isRecoverableRun.value
		) {
			return null;
		}

		isRegenerating.value = true;

		error.value = null;

		try {
			const result = await eligibilitySuggestionService.regenerate(id, runId);

			if (offeringId.value === id) {
				saveRun(result);
			}

			return result;
		} catch (e) {
			const failure = parseApiError(e, "Unable to regenerate eligibility suggestions.");

			isRegenerating.value = false;

			await reconcileFailedWrite(id, failure);

			return null;
		} finally {
			isRegenerating.value = false;
		}
	}

	/* =========================
		   RESET STORE
		========================= */

	function reset() {
		if (isGenerating.value || isRegenerating.value) {
			return;
		}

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
		isRegenerating,
		hasLoadedRuns,
		error,

		// Computed
		isBusy,
		suggestions,
		hasExistingRun,
		totalSuggested,
		threePriorityCount,
		twoPriorityCount,
		onePriorityCount,
		zeroPriorityCount,
		isRecoverableRun,
		isNewCriteria,

		// Actions
		fetchRuns,
		fetchRun,
		generateSuggestions,
		regenerateSuggestions,
		reset,
	};
});
