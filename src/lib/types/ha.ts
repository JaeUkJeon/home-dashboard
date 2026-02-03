export type HAState = {
	entity_id: string;
	state: string;
	attributes: Record<string, any>;
	last_changed?: string;
	last_updated?: string;
};

export type AreaGroup = {
	name: string;
	entities: HAState[];
};

export type AreasResponse = {
	areas: AreaGroup[];
	unassigned: HAState[];
};

export type HistoryDataPoint = {
	entity_id: string;
	state: string;
	last_changed: string;
	last_updated: string;
	attributes: Record<string, any>;
};

export type ServiceCallSpec = {
	domain: string;
	service: string;
	data: any;
};
