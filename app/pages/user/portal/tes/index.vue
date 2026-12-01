<script setup lang="ts">
import ScholarshipApplicationForm from "~/components/application/ScholarshipApplicationForm.vue";

definePageMeta({
	layout: "user-header",
});
</script>

<template>
	<ScholarshipApplicationForm program-type="tes" />
</template>
