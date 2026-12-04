<script setup>
import { onMounted, ref } from 'vue'
import { SwaggerUIBundle } from "swagger-ui-dist"
import 'swagger-ui-dist/swagger-ui.css'
import { BASE_DOMAIN } from '@/utils/originalDomain'

const swaggerContainer = ref(null)
const schemaUrl = `${import.meta.env.BASE_URL}api/openapi_combined.json`

onMounted(() => {
  SwaggerUIBundle({
    domNode: swaggerContainer.value,
    url: schemaUrl,
    responseInterceptor(response) {
      const schemaAddress = new URL(schemaUrl, window.location.origin).href
      if (!response.ok || response.url !== schemaAddress) return response

      const baseDomain = response.body?.servers?.find(server => server.variables?.baseDomain)?.variables.baseDomain
      if (baseDomain) {
        baseDomain.default = BASE_DOMAIN
        response.text = response.data = JSON.stringify(response.body)
      }
      return response
    },
  })
})
</script>

<template>
  <div style="width: 100%; height: 100%; overflow: scroll;">
    <div ref="swaggerContainer"></div>
  </div>
</template>

<style scoped>
</style>
