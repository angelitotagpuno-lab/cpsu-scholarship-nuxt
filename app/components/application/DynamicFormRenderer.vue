<script setup lang="ts">
import type { FormDefinition, FormAnswers } from "~/types/application-form";

defineProps<{
	definition: FormDefinition;
	errors?: Record<string, string>;
	disabled?: boolean;
}>();

const answers = defineModel<FormAnswers>({
	required: true,
});

const booleanOptions = [
	{ label: "Yes", value: "true" },
	{ label: "No", value: "false" },
];

function textValue(key: string): string {
	const value = answers.value[key];

	return typeof value === "string" ? value : "";
}

function booleanValue(key: string): string | undefined {
	const value = answers.value[key];

	if (value === true) return "true";
	if (value === false) return "false";

	return undefined;
}

function updateText(key: string, value: string | undefined) {
	answers.value = {
		...answers.value,
		[key]: value ?? null,
	};
}

function updateBoolean(key: string, value: string | undefined) {
	answers.value = {
		...answers.value,
		[key]: value === "true" ? true : value === "false" ? false : null,
	};
}
</script>

<template>
	<div class="space-y-5">
		<UAlert
			v-if="definition.instructions"
			color="info"
			variant="soft"
			icon="i-lucide-info"
			title="Application Instructions"
			:description="definition.instructions"
		/>

		<div class="grid grid-cols-1 gap-5 md:grid-cols-2">
			<UFormField
				v-for="field in definition.fields"
				:key="field.key"
				:label="field.label"
				:required="field.required"
				:error="errors?.[`answers.${field.key}`]"
			>
				<!-- TEXT FIELD -->
				<UInput
					v-if="field.type === 'text'"
					:model-value="textValue(field.key)"
					:placeholder="`Enter ${field.label}`"
					:disabled="disabled"
					class="w-full"
					@update:model-value="updateText(field.key, $event)"
				/>

				<!-- BOOLEAN FIELD -->
				<URadioGroup
					v-else-if="field.type === 'boolean'"
					:model-value="booleanValue(field.key)"
					:items="booleanOptions"
					:disabled="disabled"
					orientation="horizontal"
					@update:model-value="updateBoolean(field.key, $event)"
				/>

				<!-- SELECT FIELD -->
				<USelect
					v-else-if="field.type === 'select'"
					:model-value="textValue(field.key) || undefined"
					:items="field.options ?? []"
					placeholder="Select an option"
					:disabled="disabled"
					class="w-full"
					@update:model-value="updateText(field.key, $event)"
				/>
			</UFormField>
		</div>

		<div
			v-if="definition.fields.length === 0"
			class="rounded-lg bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800"
		>
			No additional information is required for this application form.
		</div>
	</div>
</template>
