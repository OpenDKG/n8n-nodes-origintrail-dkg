import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class OriginTrailDkgApi implements ICredentialType {
	name = 'originTrailDkgApi';

	displayName = 'OriginTrail DKG API';

	documentationUrl = 'https://github.com/your-handle/n8n-nodes-origintrail-dkg#credentials';

	icon = 'file:origintrail.svg' as const;

	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'http://127.0.0.1:9200',
			required: true,
			description:
				'Base URL of the DKG v10 node. The documentation default is http://127.0.0.1:9200; a local install may use another port.',
		},
		{
			displayName: 'API Token',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Bearer token for the DKG node. Use an agent-scoped token, not the node-admin token.',
		},
		{
			displayName: 'Default Context Graph ID',
			name: 'defaultContextGraphId',
			type: 'string',
			default: '',
			description: 'Optional Context Graph ID used when the node parameter is empty.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/agent/identity',
			method: 'GET',
		},
	};
}
