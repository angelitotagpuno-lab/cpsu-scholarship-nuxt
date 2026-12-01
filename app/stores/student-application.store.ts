import { defineStore } from "pinia";
import { ref } from "vue";

import { studentApplicationService } from "~/services/student-application.service";

import { parseApiError, type ApiFieldError } from "~/utils/api-error";

import type { Application, CreateApplicationPayload } from "~/types/application";

export const useStudentApplicationStore = defineStore("student-application", () => {
	const application = ref<Application | null>(null);

	const fieldErrors = ref<ApiFieldError[]>([]);

	const isSubmitting = ref(false);

	const errorMessage = ref<string | null>(null);

	/* =========================
		 SUBMIT APPLICATION
	========================= */

	async function submitApplication(payload: CreateApplicationPayload): Promise<boolean> {
		if (isSubmitting.value) {
			return false;
		}

		fieldErrors.value = [];
		application.value = null;
		isSubmitting.value = true;
		errorMessage.value = null;

		try {
			const response = await studentApplicationService.store(payload);

			application.value = response;

			return true;
		} catch (error: unknown) {
			const failure = parseApiError(error, "Failed to submit application.");

			errorMessage.value = failure.message;
			fieldErrors.value = failure.details;

			console.error("Submit application error:", error);

			return false;
		} finally {
			isSubmitting.value = false;
		}
	}

	/* =========================
		 RESET APPLICATION
	========================= */

	function reset() {
		if (isSubmitting.value) {
			return;
		}

		fieldErrors.value = [];
		application.value = null;
		isSubmitting.value = false;
		errorMessage.value = null;
	}

	return {
		application,
		fieldErrors,
		isSubmitting,
		errorMessage,

		submitApplication,
		reset,
	};
});
