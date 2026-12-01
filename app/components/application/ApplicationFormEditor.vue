<script setup lang="ts">
import { computed } from "vue";
import type { FormDefinition, FormField } from "~/types/application-form";

const props = defineProps<{
	disabled?: boolean;
}>();

const definition = defineModel<FormDefinition>({
	required: true,
});

const fieldTypes = [
	{ label: "Text Input", value: "text" },
	{ label: "Yes / No", value: "boolean" },
	{ label: "Dropdown Selection", value: "select" },
];

const reservedKeys = ["fourPsId", "pwdId", "ipId", "indigenousPeopleGroup"];

function isReserved(key: string) {
	return reservedKeys.includes(key);
}

function validKey(key: string) {
	return /^[a-z][a-zA-Z0-9]{0,63}$/.test(key) && !["constructor", "prototype"].includes(key);
}

function addField() {
	if (definition.value.fields.length >= 100) return;

	let number = definition.value.fields.length + 1;

	while (definition.value.fields.some((field) => field.key === `field${number}`)) {
		number++;
	}

	definition.value.fields.push({
		key: `field${number}`,
		label: "",
		type: "text",
		required: false,
	});
}

function removeField(index: number) {
	definition.value.fields.splice(index, 1);
}

function moveField(index: number, direction: number) {
	const fields = definition.value.fields;
	const target = index + direction;

	if (target < 0 || target >= fields.length) return;

	const field = fields[index];

	if (!field) return;

	fields.splice(index, 1);
	fields.splice(target, 0, field);
}

function changeFieldType(field: FormField, type: FormField["type"]) {
	field.type = type;

	if (type === "select") {
		field.options = field.options ?? [""];
	} else {
		delete field.options;
	}
}

function addOption(field: FormField) {
	field.options ??= [];

	if (field.options.length >= 100) return;

	field.options.push("");
}

function removeOption(field: FormField, index: number) {
	field.options?.splice(index, 1);
}

function addExportColumn() {
	if (definition.value.exportColumns.length >= 150) return;

	definition.value.exportColumns.push({
		key: "",
		header: "",
	});
}

function removeExportColumn(index: number) {
	definition.value.exportColumns.splice(index, 1);
}

const validationErrors = computed(() => {
	const errors: string[] = [];
	const fieldKeys = new Set<string>();
	const columnKeys = new Set<string>();

	if ((definition.value.instructions?.length ?? 0) > 10000) {
		errors.push("Instructions cannot exceed 10,000 characters.");
	}

	if (definition.value.fields.length > 100) {
		errors.push("A form cannot contain more than 100 fields.");
	}

	definition.value.fields.forEach((field, index) => {
		const prefix = `Field ${index + 1}`;

		if (!validKey(field.key)) {
			errors.push(`${prefix}: Invalid field key.`);
		}

		if (fieldKeys.has(field.key)) {
			errors.push(`${prefix}: Duplicate field key.`);
		}

		fieldKeys.add(field.key);

		if (!field.label.trim() || field.label.length > 200) {
			errors.push(`${prefix}: Enter a valid field label.`);
		}

		if (isReserved(field.key)) {
			if (field.type === "boolean") {
				errors.push(`${prefix}: Priority fields cannot be Yes/No.`);
			}

			if (field.required) {
				errors.push(`${prefix}: Priority fields must be optional.`);
			}
		}

		if (field.type === "select") {
			const options = field.options ?? [];

			if (options.length === 0 || options.length > 100) {
				errors.push(`${prefix}: Enter 1 to 100 options.`);
			}

			if (options.some((option) => !option.trim() || option.length > 200)) {
				errors.push(`${prefix}: Options must be valid and nonblank.`);
			}

			if (new Set(options).size !== options.length) {
				errors.push(`${prefix}: Duplicate dropdown options.`);
			}
		} else if (field.options !== undefined) {
			errors.push(`${prefix}: Only dropdown fields may have options.`);
		}
	});

	if (definition.value.exportColumns.length > 150) {
		errors.push("A form cannot contain more than 150 export columns.");
	}

	definition.value.exportColumns.forEach((column, index) => {
		const prefix = `Export column ${index + 1}`;

		if (!validKey(column.key)) {
			errors.push(`${prefix}: Invalid column key.`);
		}

		if (columnKeys.has(column.key)) {
			errors.push(`${prefix}: Duplicate column key.`);
		}

		columnKeys.add(column.key);

		if (!column.header.trim() || column.header.length > 200) {
			errors.push(`${prefix}: Enter a valid column header.`);
		}
	});

	return errors;
});

defineExpose({
	validationErrors,
});
</script>

<template>
	<div class="space-y-6">
		<!-- FORM INSTRUCTIONS -->
		<UCard>
			<template #header>
				<div>
					<h3 class="font-semibold">Application Instructions</h3>
					<p class="text-sm text-slate-500">Instructions displayed to student applicants.</p>
				</div>
			</template>

			<UTextarea
				v-model="definition.instructions"
				placeholder="Enter application instructions..."
				:rows="5"
				:maxlength="10000"
				:disabled="props.disabled"
				class="w-full"
			/>
		</UCard>

		<!-- DYNAMIC FIELDS -->
		<UCard>
			<template #header>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h3 class="font-semibold">Application Fields</h3>
						<p class="text-sm text-slate-500">Configure additional scholarship requirements.</p>
					</div>

					<UButton
						label="Add Field"
						icon="i-lucide-plus"
						color="success"
						:disabled="props.disabled || definition.fields.length >= 100"
						@click="addField"
					/>
				</div>
			</template>

			<div class="space-y-4">
				<div
					v-if="!definition.fields.length"
					class="rounded-lg border border-dashed border-slate-300 p-8 text-center dark:border-slate-700"
				>
					<UIcon
						name="i-lucide-list-plus"
						class="mb-2 size-8 text-slate-400"
					/>
					<p class="text-sm text-slate-500">No additional fields configured.</p>
				</div>

				<div
					v-for="(field, index) in definition.fields"
					:key="index"
					class="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
				>
					<div class="flex items-center justify-between gap-2">
						<div class="flex items-center gap-2">
							<UBadge
								color="neutral"
								variant="soft"
							>
								Field {{ index + 1 }}
							</UBadge>

							<UBadge
								v-if="isReserved(field.key)"
								color="warning"
								variant="soft"
							>
								Priority Field
							</UBadge>
						</div>

						<div class="flex items-center gap-1">
							<UButton
								icon="i-lucide-arrow-up"
								color="neutral"
								variant="ghost"
								:disabled="props.disabled || index === 0"
								aria-label="Move field up"
								@click="moveField(index, -1)"
							/>

							<UButton
								icon="i-lucide-arrow-down"
								color="neutral"
								variant="ghost"
								:disabled="props.disabled || index === definition.fields.length - 1"
								aria-label="Move field down"
								@click="moveField(index, 1)"
							/>

							<UButton
								icon="i-lucide-trash-2"
								color="error"
								variant="ghost"
								:disabled="props.disabled"
								aria-label="Remove field"
								@click="removeField(index)"
							/>
						</div>
					</div>

					<div class="grid gap-4 md:grid-cols-2">
						<UFormField
							label="Field Label"
							required
						>
							<UInput
								v-model="field.label"
								placeholder="e.g. Learner Reference Number"
								:maxlength="200"
								:disabled="props.disabled"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Field Key"
							required
							hint="Unique identifier"
						>
							<UInput
								v-model="field.key"
								placeholder="e.g. lrn"
								:maxlength="64"
								:disabled="props.disabled"
								class="w-full"
							/>
						</UFormField>

						<UFormField label="Field Type">
							<USelect
								:model-value="field.type"
								:items="fieldTypes"
								:disabled="props.disabled"
								class="w-full"
								@update:model-value="changeFieldType(field, $event as FormField['type'])"
							/>
						</UFormField>

						<UFormField label="Required Field">
							<div class="flex min-h-8 items-center">
								<USwitch
									v-model="field.required"
									:disabled="props.disabled || isReserved(field.key)"
									label="Required for submission"
								/>
							</div>
						</UFormField>
					</div>

					<UAlert
						v-if="isReserved(field.key)"
						color="warning"
						variant="soft"
						icon="i-lucide-info"
						description="This key is used for eligibility ranking. It must remain optional and use a text or dropdown field."
					/>

					<!-- SELECT OPTIONS -->
					<div
						v-if="field.type === 'select'"
						class="space-y-3 rounded-lg bg-slate-50 p-4 dark:bg-slate-800/50"
					>
						<div class="flex items-center justify-between">
							<p class="text-sm font-medium">Dropdown Options</p>

							<UButton
								label="Add Option"
								icon="i-lucide-plus"
								size="xs"
								color="neutral"
								variant="outline"
								:disabled="props.disabled || (field.options?.length ?? 0) >= 100"
								@click="addOption(field)"
							/>
						</div>

						<div
							v-for="(_, optionIndex) in field.options"
							:key="optionIndex"
							class="flex items-center gap-2"
						>
							<UInput
								v-if="field.options"
								v-model="field.options[optionIndex]"
								:placeholder="`Option ${optionIndex + 1}`"
								:maxlength="200"
								:disabled="props.disabled"
								class="flex-1"
							/>

							<UButton
								icon="i-lucide-x"
								color="error"
								variant="ghost"
								:disabled="props.disabled"
								aria-label="Remove option"
								@click="removeOption(field, optionIndex)"
							/>
						</div>
					</div>
				</div>
			</div>

			<template #footer>
				<p class="text-xs text-slate-500">{{ definition.fields.length }} / 100 fields</p>
			</template>
		</UCard>

		<!-- EXPORT COLUMNS -->
		<UCard>
			<template #header>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h3 class="font-semibold">Export Columns</h3>
						<p class="text-sm text-slate-500">
							Configure logical column mapping for future exports.
						</p>
					</div>

					<UButton
						label="Add Column"
						icon="i-lucide-plus"
						color="neutral"
						variant="outline"
						:disabled="props.disabled || definition.exportColumns.length >= 150"
						@click="addExportColumn"
					/>
				</div>
			</template>

			<div class="space-y-3">
				<p
					v-if="!definition.exportColumns.length"
					class="py-4 text-center text-sm text-slate-500"
				>
					No export columns configured.
				</p>

				<div
					v-for="(column, index) in definition.exportColumns"
					:key="index"
					class="grid items-end gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-[1fr_1fr_auto] dark:border-slate-700"
				>
					<UFormField label="Column Key">
						<UInput
							v-model="column.key"
							placeholder="e.g. lrn"
							:maxlength="64"
							:disabled="props.disabled"
							class="w-full"
						/>
					</UFormField>

					<UFormField label="Column Header">
						<UInput
							v-model="column.header"
							placeholder="e.g. Learner Reference Number"
							:maxlength="200"
							:disabled="props.disabled"
							class="w-full"
						/>
					</UFormField>

					<UButton
						icon="i-lucide-trash-2"
						color="error"
						variant="ghost"
						:disabled="props.disabled"
						aria-label="Remove column"
						@click="removeExportColumn(index)"
					/>
				</div>
			</div>
		</UCard>

		<!-- VALIDATION -->
		<UAlert
			v-if="validationErrors.length"
			color="warning"
			variant="soft"
			icon="i-lucide-alert-circle"
			title="Please review the form configuration"
		>
			<template #description>
				<ul class="list-disc space-y-1 pl-4">
					<li
						v-for="(error, index) in validationErrors"
						:key="index"
					>
						{{ error }}
					</li>
				</ul>
			</template>
		</UAlert>
	</div>
</template>
