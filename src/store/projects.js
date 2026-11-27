import { defineStore } from 'pinia';

export const defaultProjectId = 'general';
export const projectTitleLimits = { min: 3, max: 40 };

export const useProjectsStore = defineStore('projects', {
  state: () => ({
    projects: [
      { id: defaultProjectId, title: 'Загальні' },
      { id: 'study', title: 'Навчання' },
      { id: 'personal', title: 'Особисті' },
    ],
    nextProjectId: 1,
  }),

  getters: {
    projectCount: state => state.projects.length,
    projectTitle: state => id => state.projects.find(project => project.id === id)?.title ?? 'Загальні',
  },

  actions: {
    addProject(rawTitle) {
      const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
      if (title.length < projectTitleLimits.min || title.length > projectTitleLimits.max) return null;

      const key = title.toLocaleLowerCase('uk-UA');
      if (this.projects.some(project => project.title.toLocaleLowerCase('uk-UA') === key)) return null;

      const project = { id: `project-${this.nextProjectId}`, title };
      this.nextProjectId += 1;
      this.projects.push(project);
      return project;
    },
  },
});
