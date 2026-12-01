import { defineStore } from "pinia";
import { ref } from "vue";

import { analyticsService } from "~/services/analytics.service";
import { parseApiError } from "~/utils/api-error";

import type {
	AnalyticsMetric,
	AnalyticsMetricDefinition,
	AnalyticsResponse,
	AnalyticsChatMessage,
	AnalyticsFilters,
} from "~/types/analytics";

export const useAnalyticsStore = defineStore("analytics", () => {
	const metrics = ref<AnalyticsMetricDefinition[]>([]);

	const results = ref<Partial<Record<AnalyticsMetric, AnalyticsResponse>>>({});

	const chatHistory = ref<AnalyticsChatMessage[]>([]);
	const chatAnswer = ref("");
	const chatError = ref<string | null>(null);

	const isLoading = ref(false);
	const isLoadingMetrics = ref(false);
	const isChatting = ref(false);

	const errorMessage = ref<string | null>(null);

	/* =========================
		 ERROR HANDLING
	========================= */

	function getError(error: unknown): string {
		const failure = parseApiError(error, "Analytics request failed.");

		if (failure.status === 401) {
			return "Session expired. Please log in again.";
		}

		if (failure.status === 403) {
			return "You do not have permission to access analytics.";
		}

		return failure.message;
	}

	/* =========================
		 FETCH METRICS
	========================= */

	async function fetchMetrics(): Promise<boolean> {
		if (isLoadingMetrics.value) return false;

		isLoadingMetrics.value = true;
		errorMessage.value = null;
		metrics.value = [];

		try {
			const response = await analyticsService.metrics();

			metrics.value = response.data ?? [];

			return true;
		} catch (error) {
			errorMessage.value = getError(error);

			return false;
		} finally {
			isLoadingMetrics.value = false;
		}
	}

	/* =========================
		 FETCH STATISTICS
	========================= */

	async function fetchStatistics(filters: AnalyticsFilters = {}): Promise<boolean> {
		if (isLoading.value) return false;

		isLoading.value = true;
		errorMessage.value = null;
		results.value = {};

		const requested: AnalyticsMetric[] = [
			"total_students",
			"pending_applications",
			"approved_applications",
			"approved_scholars",
		];

		try {
			const responses = await Promise.allSettled(
				requested.map((metric) =>
					analyticsService.query({
						metric,
						filters,
					}),
				),
			);

			const errors: string[] = [];

			responses.forEach((response, index) => {
				const metric = requested[index];

				if (!metric) return;

				if (response.status === "rejected") {
					errors.push(getError(response.reason));
					return;
				}

				const data = response.value;

				if (data.unsupportedReason) {
					errors.push(data.unsupportedReason);
					return;
				}

				if (!data.result) {
					errors.push(`No analytics result returned for ${metric}.`);
					return;
				}

				results.value[metric] = data;
			});

			if (errors.length > 0) {
				errorMessage.value = errors[0] ?? "Some analytics metrics are unavailable.";

				return false;
			}

			return true;
		} catch (error) {
			errorMessage.value = getError(error);

			return false;
		} finally {
			isLoading.value = false;
		}
	}

	/* =========================
		 CLEAR STATISTICS
	========================= */

	function clearStatistics() {
		if (isLoading.value) return;

		results.value = {};
		errorMessage.value = null;
	}

	/* =========================
		 ANALYTICS ASSISTANT
	========================= */

	async function askAnalytics(message: string): Promise<boolean> {
		const question = message.trim();

		if (!question || isChatting.value) {
			return false;
		}

		isChatting.value = true;
		chatError.value = null;
		chatAnswer.value = "";

		try {
			const response = await analyticsService.chat({
				message: question,
				history: chatHistory.value.slice(-20),
			});

			chatAnswer.value = response.answer;

			chatHistory.value.push(
				{
					role: "user",
					content: question,
				},
				{
					role: "assistant",
					content: response.answer,
				},
			);

			chatHistory.value = chatHistory.value.slice(-20);

			return true;
		} catch (error) {
			chatError.value = getError(error);

			return false;
		} finally {
			isChatting.value = false;
		}
	}

	/* =========================
		 CLEAR CHAT
	========================= */

	function clearChat() {
		if (isChatting.value) return;

		chatHistory.value = [];
		chatAnswer.value = "";
		chatError.value = null;
	}

	return {
		metrics,
		results,

		chatHistory,
		chatAnswer,
		chatError,

		isLoading,
		isLoadingMetrics,
		isChatting,
		errorMessage,

		fetchMetrics,
		fetchStatistics,
		clearStatistics,

		askAnalytics,
		clearChat,
	};
});
