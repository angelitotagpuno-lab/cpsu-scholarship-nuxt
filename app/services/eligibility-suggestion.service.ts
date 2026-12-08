import type {
	EligibilityRunDetail,
	EligibilityRunListResponse,
} from "~/types/eligibility-suggestion";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

/* =========================
   GENERATE SUGGESTIONS
========================= */

function generate(offeringId: string): Promise<EligibilityRunDetail> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/generate`, {
		...api(),
		method: "POST",
		retry: 0,
	});
}

/* =========================
   GET SAVED RUNS
========================= */

function index(offeringId: string): Promise<EligibilityRunListResponse> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/runs`, {
		...api(),
		method: "GET",
	});
}

/* =========================
   GET SPECIFIC RUN
========================= */

function show(offeringId: string, runId: string): Promise<EligibilityRunDetail> {
	return $fetch(`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/runs/${runId}`, {
		...api(),
		method: "GET",
	});
}

/* =========================
   RECOVER EXISTING RUN
========================= */

function regenerate(offeringId: string, runId: string): Promise<EligibilityRunDetail> {
	return $fetch(
		`/api/v1/program-offerings/${offeringId}/eligibility-suggestions/runs/${runId}/regenerate`,
		{
			...api(),
			method: "POST",
			retry: 0,
		},
	);
}

export const eligibilitySuggestionService = {
	generate,
	index,
	show,
	regenerate,
};
