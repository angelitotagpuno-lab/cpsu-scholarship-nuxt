<script setup lang="ts">
definePageMeta({
	layout: "user-header",
	middleware: [
		() =>
			navigateTo("/user/user-liquidation", {
				replace: true,
			}),
	],
});
</script>

<template>
	<div />
</template>
