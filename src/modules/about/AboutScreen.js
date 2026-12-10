import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector, DataTableCard2, DateTime } from 'asab_webui_components';

import { getBrandImage } from '../../components/branding/BrandImage';

import {
	Container, Row, Col,
	Card, CardHeader, CardBody,
} from 'reactstrap';

import './AboutScreen.scss';

function AboutScreen(props) {
	const [ brandImage, setBrandImage ] = useState(undefined);
	const theme = useAppSelector(state => state.theme);

	useEffect(() => {
		setBrandImage(getBrandImage(props, theme));
	}, [theme]);

	return (
		<Container className='pt-5'>
			<Row className="justify-content-center">
				<Col md={12} lg={8} className="d-flex flex-column gap-4">
					{brandImage	 ? (
						<img
							src={brandImage.full}
							alt="TeskaLabs logo"
						/>
					) : null}
					<AboutInfoRow />
					<ApplicationManifestsCard app={props.app}/>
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
	const title = useAppSelector(state => state.config?.title);
	const vendor = useAppSelector(state => state.config?.vendor);
	const website = useAppSelector(state => state.config?.website);
	const email = useAppSelector(state => state.config?.email);

	/*
		About contact fields come from application config (Redux).
		Each entry is included only when the value is set; the card is hidden when none are.
	*/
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
			<CardHeader className="card-header-flex">
				<div className="flex-fill">
					<h3>
						{t('AboutCard|About')} {title}
					</h3>
				</div>
			</CardHeader>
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

function ApplicationManifestsCard({ app }) {
	const { t } = useTranslation();
	const manifests = app.Manifest.list();

	if (!(manifests?.length > 0)) {
		return null;
	}

	const loader = async () => ({
		count: manifests.length,
		rows: manifests,
	});

	const columns = [
		{
			title: t('General|Name'),
			colStyle: { width: '33%' },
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
			colStyle: { width: '33%' },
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
			colStyle: { width: '33%' },
			render: ({ row }) => {
				const builtAt = row.created_at;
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
			<DataTableCard2
				columns={columns}
				loader={loader}
				header={<Header />}
				disableParams={true}
				hideFooter={true}
				className="about-application-versions"
			/>
	);
}
