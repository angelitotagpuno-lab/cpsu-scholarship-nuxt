export interface ApiFieldError {
	field: string;
	message: string;
}

interface ApiErrorDetail {
	code?: string;
	message?: string;
	details?: ApiFieldError[];
}

interface ErrorBody {
	message?: string;
	detail?: string;
	error?: string | ApiErrorDetail;
}

export function parseApiError(error: unknown, fallback = "Request failed") {
	const e = error as {
		data?: ErrorBody;
		response?: {
			status?: number;
			_data?: ErrorBody;
		};
		status?: number;
		statusCode?: number;
		message?: string;
	} | null;

	const body = e?.data ?? e?.response?._data;

	const nested = typeof body?.error === "object" ? body.error : undefined;

	return {
		status: e?.statusCode ?? e?.status ?? e?.response?.status,

		code: nested?.code,

		message:
			nested?.message ||
			body?.message ||
			body?.detail ||
			(typeof body?.error === "string" ? body.error : undefined) ||
			e?.message ||
			fallback,

		details: Array.isArray(nested?.details) ? nested.details : [],
	};
}
