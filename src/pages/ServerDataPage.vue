<script setup>
import ServerDataWorkspace from './ServerDataWorkspace.vue';
import { projectsApi, tasksApi } from '../services/d1-client.js';
</script>

<template>
  <f7-page name="server-data" class="tf3-page">
    <f7-navbar title="Серверні дані" back-link="Назад" />
    <div class="tf3-container">
      <ServerDataWorkspace :projects-api="projectsApi" :tasks-api="tasksApi" />
    </div>
  </f7-page>
</template>
