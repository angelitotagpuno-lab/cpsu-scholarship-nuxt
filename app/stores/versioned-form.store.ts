import { defineStore } from "pinia";
import { ref } from "vue";

import type { FormAnswers, FormVersion } from "~/types/application-form";

import type { VersionedApplicationPayload } from "~/types/application";

function initialStudent() {
	return {
		firstName: "",
		lastName: "",
		middleName: "",
		extName: "",
		gender: "",
		birthdate: "",
		courseId: "",
		yearLevel: "",
		email: "",
		contactNumber: "",
	};
}

function initialAddress() {
	return {
		province: "",
		cityMunicipality: "",
		barangay: "",
		street: "",
		zipCode: "",
	};
}

function initialMother() {
	return {
		firstName: "",
		lastName: "",
		middleName: "",
	};
}

export const useVersionedFormStore = defineStore("versioned-form", () => {
	const student = ref(initialStudent());
	const address = ref(initialAddress());
	const mother = ref(initialMother());

	const formVersion = ref<FormVersion | null>(null);
	const answers = ref<FormAnswers>({});

	function initialize(version: FormVersion) {
		reset();

		formVersion.value = version;

		for (const field of version.definition.fields) {
			answers.value[field.key] = null;
		}
	}

	function validate(): Record<string, string> {
		const errors: Record<string, string> = {};

		const version = formVersion.value;

		if (!version) {
			errors.formVersionId = "Application form is not configured.";
			return errors;
		}

		function required(key: string, value: string, label: string) {
			if (!value.trim()) {
				errors[key] = `${label} is required.`;
			}
		}

		required("firstName", student.value.firstName, "First name");
		required("lastName", student.value.lastName, "Last name");
		required("gender", student.value.gender, "Gender");
		required("birthdate", student.value.birthdate, "Birthdate");
		required("courseId", student.value.courseId, "Course");
		required("yearLevel", student.value.yearLevel, "Year level");
		required("email", student.value.email, "Email");
		required("contactNumber", student.value.contactNumber, "Contact number");

		if (!["male", "female"].includes(student.value.gender)) {
			errors.gender = "Select a valid gender.";
		}

		if (!["1", "2", "3", "4"].includes(student.value.yearLevel)) {
			errors.yearLevel = "Select a valid year level.";
		}

		if (student.value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.value.email)) {
			errors.email = "Enter a valid email address.";
		}

		required("addresses.0.province", address.value.province, "Province");

		required(
			"addresses.0.cityMunicipality",
			address.value.cityMunicipality,
			"City or municipality",
		);

		required("addresses.0.zipCode", address.value.zipCode, "ZIP code");

		if (version.programType === "tes") {
			required("middleName", student.value.middleName, "Middle name");

			required("addresses.0.barangay", address.value.barangay, "Barangay");

			required("parents.0.firstName", mother.value.firstName, "Mother's given name");

			required("parents.0.lastName", mother.value.lastName, "Mother's maiden surname");
		}

		for (const field of version.definition.fields) {
			const value = answers.value[field.key];

			const empty =
				value === null || value === undefined || (typeof value === "string" && !value.trim());

			const key = `answers.${field.key}`;

			if (empty) {
				if (field.required) {
					errors[key] = `${field.label} is required.`;
				}

				continue;
			}

			if (field.type === "boolean" && typeof value !== "boolean") {
				errors[key] = "Select Yes or No.";
			}

			if (field.type === "text" && typeof value !== "string") {
				errors[key] = "Enter a valid text value.";
			}

			if (
				field.type === "select" &&
				(typeof value !== "string" || !field.options?.includes(value))
			) {
				errors[key] = "Select a valid option.";
			}
		}

		return errors;
	}

	function buildPayload(studentId: string, offeringId: string): VersionedApplicationPayload {
		const version = formVersion.value;

		if (!version) {
			throw new Error("Application form is not configured.");
		}

		if (version.offeringId !== offeringId) {
			throw new Error("Form version does not belong to this offering.");
		}

		const cleanAnswers: FormAnswers = {};

		for (const field of version.definition.fields) {
			const value = answers.value[field.key];

			cleanAnswers[field.key] = typeof value === "string" ? value.trim() || null : (value ?? null);
		}

		return {
			studentId,
			offeringId,
			formVersionId: version.id,
			answers: cleanAnswers,

			firstName: student.value.firstName.trim(),
			lastName: student.value.lastName.trim(),
			middleName: student.value.middleName.trim() || undefined,
			extName: student.value.extName.trim() || undefined,

			gender: student.value.gender,
			birthdate: student.value.birthdate,
			courseId: student.value.courseId,
			yearLevel: student.value.yearLevel,
			email: student.value.email.trim(),
			contactNumber: student.value.contactNumber.trim(),

			addresses: [
				{
					type: "permanent",
					province: address.value.province.trim(),
					cityMunicipality: address.value.cityMunicipality.trim(),
					barangay: address.value.barangay.trim() || undefined,
					street: address.value.street.trim() || null,
					zipCode: address.value.zipCode.trim(),
				},
			],

			parents:
				version.programType === "tes"
					? [
							{
								type: "mother",
								firstName: mother.value.firstName.trim(),
								lastName: mother.value.lastName.trim(),
								middleName: mother.value.middleName.trim() || null,
							},
						]
					: [],
		};
	}

	function reset() {
		student.value = initialStudent();
		address.value = initialAddress();
		mother.value = initialMother();

		formVersion.value = null;
		answers.value = {};
	}

	return {
		student,
		address,
		mother,
		formVersion,
		answers,

		initialize,
		validate,
		buildPayload,
		reset,
	};
});
