import React, { useState, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector, DataTableCard2, DateTime } from 'asab_webui_components';

import { getBrandImage } from '../../components/branding/BrandImage';
import { listManifests } from './manifestRegistry.js';

import {
	Container, Row, Col,
	Card, CardBody,
} from 'reactstrap';

import './AboutScreen.scss';

function AboutScreen(props) {
	const theme = useAppSelector(state => state.theme);
	const [ brandImage, setBrandImage ] = useState(null);
	const showAppManifests = listManifests().count > 0;

	useLayoutEffect(() => {
		setBrandImage(getBrandImage(props, theme));
	}, [theme]);

	return (
		<Container className="h-100 pt-5">
			<Row className="justify-content-center h-100">
				<Col md={12} lg={8} className="d-flex flex-column gap-3 h-100">
					<div
						className="d-flex align-items-center justify-content-center w-100 flex-shrink-0"
						style={{ height: 100 }}
					>
						{brandImage ?
							<img
								className="img-fluid mh-100 object-fit-contain"
								src={brandImage?.full}
								alt="TeskaLabs logo"
							/>
							: null}
					</div>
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
		<Card>
			<CardBody>
				<Row className="g-0 align-items-stretch">
					{tiles.map((tile) => (
						<Col
							key={tile.label}
							md={4}
							className="text-start p-2"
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
			render: ({ row }) => {
				const label = row.displayName ?? row.id;
				return (
					<div className="fw-semibold text-truncate" title={label}>
						{label}
					</div>
				);
			},
		},
		{
			title: 'Tag', // No need to translate
			render: ({ row }) => {
				const tag = row.version ?? '';
				return (
					<div className="font-monospace text-truncate" title={tag}>
						{tag}
					</div>
				);
			},
		},
		{
			title: t('AboutCard|Built at'),
			render: ({ row }) => {
				const builtAt = row.created_at ?? '';
				return (
					<div className="text-truncate" title={builtAt}>
						<DateTime value={builtAt} />
					</div>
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
		<div className="h-100">
			<DataTableCard2
				columns={columns}
				loader={loader}
				header={<Header />}
				disableParams={true}
				className="about-application-versions"
			/>
		</div>
	);
}
