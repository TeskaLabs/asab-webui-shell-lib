import React, { useState, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector, DataTableCard2, DateTime } from 'asab_webui_components';

import { getBrandImage } from '../../components/branding/BrandImage';
import { listManifests } from './manifestRegistry.js';

import {
	Container, Row, Col,
	Card, CardBody,
} from 'reactstrap';


function AboutScreen(props) {
	const theme = useAppSelector(state => state.theme);
	const [ brandImage, setBrandImage ] = useState(null);
	const showAppManifests = listManifests().count > 0;

	useLayoutEffect(() => {
		setBrandImage(getBrandImage(props, theme));
	}, [theme]);

	return (
		<Container className="h-100 py-4">
			<Row className="justify-content-center">
				<Col lg={10} xl={9}>
					{brandImage ?
						<img
							src={brandImage?.full}
							alt="TeskaLabs logo"
							className="mb-4"
						/>
					: null}
					<AboutInfoRow />
					{showAppManifests && (
						<ApplicationManifestsCard />
					)}
				</Col>
			</Row>
		</Container>
	);
}

export default AboutScreen;


/*

	Language localizations for AboutCard can be added to the translation.json files of
	public/locales/en & public/locales/cs

	Example:

	{
		"AboutCard": {
			"Vendor": "Vendor Ltd"
			"Web site": "https://example.com",
		}
	}

*/

function AboutInfoRow() {
	const { t } = useTranslation();
	const vendor = useAppSelector(state => state.config?.vendor);
	const website = useAppSelector(state => state.config?.website);
	const email = useAppSelector(state => state.config?.email);

	const tiles = [
		vendor && {
			label: t('AboutCard|Vendor'),
			value: vendor,
		},
		website && {
			label: t('AboutCard|Website'),
			value: (
				<a href={website} target="_blank" rel="noopener noreferrer">{website}</a>
			),
		},
		email && {
			label: t('AboutCard|Email'),
			value: (
				<a href={`mailto:${email}`}>{email}</a>
			),
		},
	].filter(Boolean);

	if (tiles.length === 0) {
		return null;
	}

	return (
		<Card className="mb-4">
			<CardBody className="p-0">
				<Row className="g-0 align-items-stretch">
					{tiles.map((tile) => (
						<Col
							key={tile.label}
							md={4}
							className='text-start p-4'
						>
							<p className="text-body-secondary small mb-2">{tile.label}</p>
							<p className="mb-0">{tile.value}</p>
						</Col>
					))}
				</Row>
			</CardBody>
		</Card>
	);
}

function ApplicationManifestsCard() {
	const { t } = useTranslation();

	const loader = async ({ params }) => {
		const { count, data } = listManifests(params);
		return { count, rows: data };
	};

	const columns = [
		{
			title: t('General|Name'),
			thStyle: { width: '8rem', maxWidth: '12rem' },
			render: ({ row }) => {
				const label = row.displayName ?? row.id;
				return (
					<span className="fw-semibold d-block text-truncate" title={label}>
						{label}
					</span>
				);
			},
		},
		{
			title: 'Tag', // No need to translate
			thStyle: { width: '8rem', maxWidth: '12rem' },
			render: ({ row }) => {
				const tag = row.version ?? '';
				return (
					<span className="font-monospace d-block text-truncate" title={tag}>
						{tag}
					</span>
				);
			},
		},
		{
			title: t('AboutCard|Built at'),
			thStyle: { width: '8rem', maxWidth: '12rem' },
			render: ({ row }) => {
				const builtAt = row.created_at ?? '';
				return (
					<span className="d-block text-truncate" title={builtAt}>
						<DateTime value={builtAt} />
					</span>
				);
			},
		},
	];

	const Header = () => (
		<div className="flex-fill">
			<h3>{t('AboutCard|Application versions')}</h3>
		</div>
	);

	return (
		<DataTableCard2
			columns={columns}
			loader={loader}
			header={<Header />}
			disableParams={true}
			className='h-100'
		/>
	);
}
