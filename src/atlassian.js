// Thin Jira and Confluence REST clients on Forge's product fetch API.
import api, { route } from '@forge/api';

async function json(res, what) {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${what} failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
}

function adfParagraphs(text) {
  return {
    type: 'doc',
    version: 1,
    content: text.split('\n').map(line => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : []
    }))
  };
}

export const jira = {
  // Open Highest-priority issues in the release's project, excluding the release issue itself.
  async openBlockers(issueKey) {
    const project = issueKey.split('-')[0];
    const jql = `project = "${project}" AND priority = Highest AND statusCategory != Done AND key != "${issueKey}" ORDER BY created DESC`;
    try {
      const res = await api.asApp().requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&fields=key&maxResults=50`,
        { headers: { Accept: 'application/json' } }
      );
      const data = await json(res, 'Jira search');
      const keys = (data.issues || []).map(i => i.key);
      return { count: keys.length, keys, capped: !data.isLast };
    } catch (err) {
      console.error(err);
      return { count: null, keys: [], error: true };
    }
  },

  async setIssueProperty(issueKey, propertyKey, value) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    });
    await json(res, 'Jira issue property write');
  },

  async getIssueProperty(issueKey, propertyKey) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`, {
      headers: { Accept: 'application/json' }
    });
    if (res.status === 404) return null;
    const data = await json(res, 'Jira issue property read');
    return data?.value ?? null;
  },

  async addComment(issueKey, text) {
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adfParagraphs(text) })
    });
    await json(res, 'Jira comment');
  }
};

export const confluence = {
  async addFooterComment(contentId, storageHtml, contentType = 'page') {
    const target = contentType === 'blogpost' ? { blogPostId: String(contentId) } : { pageId: String(contentId) };
    const res = await api.asApp().requestConfluence(route`/wiki/api/v2/footer-comments`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...target, body: { representation: 'storage', value: storageHtml } })
    });
    await json(res, 'Confluence footer comment');
  }
};
